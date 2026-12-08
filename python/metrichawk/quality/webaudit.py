"""HawkAudit-Web: SSRF-safe public HTML instrumentation & schema readiness auditor.

Inspects public marketing/product web pages (never private authenticated views or user documents),
enforces private-IP SSRF guards and robots.txt compliance, inventories client tracking scripts
and consent gates, and synthesizes candidate MetricHawk Event Contracts.
"""

from __future__ import annotations

import ipaddress
import re
import socket
from html.parser import HTMLParser
from typing import Any
from urllib import robotparser
from urllib.parse import urlparse

import httpx

_TRACKER_SIGNATURES: list[tuple[str, str, str, re.Pattern[str]]] = [
    ("MetricHawk SDK", "Explicit Schema Analytics", "Low", re.compile(r"@metrichawk/sdk|metrichawk", re.I)),
    ("Google Tag Manager / GA4", "Marketing & Web Analytics", "Medium", re.compile(r"googletagmanager\.com|gtag\(|G-[A-Z0-9]{6,}", re.I)),
    ("Segment", "CDP / Multi-Destination", "Medium", re.compile(r"cdn\.segment\.com|analytics\.load\(", re.I)),
    ("PostHog", "Autocapture / Replay Risk", "High", re.compile(r"posthog\.com|posthog\.init", re.I)),
    ("Mixpanel", "Product Analytics", "Medium", re.compile(r"cdn\.mxpnl\.com|mixpanel\.init", re.I)),
    ("Amplitude", "Product Analytics", "Medium", re.compile(r"cdn\.amplitude\.com|amplitude\.getInstance", re.I)),
    ("Hotjar / FullStory", "Session Replay (Out of MetricHawk Policy)", "High", re.compile(r"static\.hotjar\.com|fullstory\.com/s/fs\.js", re.I)),
    ("Meta Pixel", "Ad Conversion Pixel", "High", re.compile(r"connect\.facebook\.net|fbq\(", re.I)),
]

_CMP_RE = re.compile(r"cookiebot|onetrust|cookie-consent|consentmanager|trustarc|setConsent\(", re.I)
_AUTOCAPTURE_RE = re.compile(r"autocapture\s*:\s*true|record_sessions|session_recording", re.I)
_SNAKE_CLEAN_RE = re.compile(r"[^a-z0-9]+")


def validate_public_http_url(url: str, *, resolve_dns: bool = True) -> str:
    """Validate URL scheme and verify resolved IP addresses are strictly public (SSRF guard)."""
    parsed = urlparse(url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("URL must use http:// or https:// with a valid hostname")

    host = parsed.hostname.lower().strip(".")
    blocked_hosts = {"localhost", "127.0.0.1", "0.0.0.0", "metadata.google.internal", "169.254.169.254"}
    if host in blocked_hosts or host.endswith(".local") or host.endswith(".internal"):
        raise ValueError(f"Host '{host}' is blocked by SSRF private-network guard")

    try:
        ip_literal = ipaddress.ip_address(host)
        if not ip_literal.is_global:
            raise ValueError("Non-public IP address literals are blocked by SSRF guard")
    except ValueError as exc:
        if "SSRF guard" in str(exc):
            raise
        if resolve_dns:
            try:
                addr_info = socket.getaddrinfo(host, None)
            except socket.gaierror as dns_exc:
                raise ValueError(f"Could not resolve public hostname '{host}': {dns_exc}") from dns_exc
            for entry in addr_info:
                resolved_ip = entry[4][0]
                ip_obj = ipaddress.ip_address(resolved_ip)
                if not ip_obj.is_global:
                    raise ValueError(f"Resolved IP for '{host}' is non-public and blocked by SSRF guard")

    return parsed.geturl()


class _DomSignalParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.in_title = False
        self.title_parts: list[str] = []
        self.meta_description = ""
        self.canonical_url = ""
        self.script_srcs: list[str] = []
        self.interactive_labels: list[tuple[str, str]] = []
        self._capture_tag: str | None = None
        self._capture_href: str = ""
        self._capture_buf: list[str] = []
        self.form_count = 0
        self.json_ld_count = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        t = tag.lower()
        if t == "title":
            self.in_title = True
        elif t == "meta" and attr_map.get("name", "").lower() == "description":
            self.meta_description = attr_map.get("content", "")[:240]
        elif t == "link" and "canonical" in attr_map.get("rel", "").lower():
            self.canonical_url = attr_map.get("href", "")[:240]
        elif t == "script":
            if attr_map.get("src"):
                self.script_srcs.append(attr_map["src"])
            if attr_map.get("type", "").lower() == "application/ld+json":
                self.json_ld_count += 1
        elif t == "form":
            self.form_count += 1
        elif t in {"a", "button"}:
            self._capture_tag = t
            self._capture_href = attr_map.get("href", "")
            self._capture_buf = []

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "title":
            self.in_title = False
        elif self._capture_tag == t:
            label = " ".join("".join(self._capture_buf).split())[:80]
            if label:
                self.interactive_labels.append((label, self._capture_href[:120]))
            self._capture_tag = None

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_parts.append(data)
        if self._capture_tag:
            self._capture_buf.append(data)


def _to_candidate_event_name(label: str) -> str:
    slug = _SNAKE_CLEAN_RE.sub("_", label.lower()).strip("_")
    tokens = [tok for tok in slug.split("_") if tok][:3]
    if not tokens:
        return "cta_interacted"
    joined = "_".join(tokens)
    if not joined[0].isalpha():
        joined = f"action_{joined}"
    if joined.endswith(("_clicked", "_submitted", "_viewed", "_started")):
        return joined[:64]
    return f"{joined}_clicked"[:64]


def audit_html_instrumentation(*, url: str, html: str) -> dict[str, Any]:
    """Parse HTML markup to inventory tracking footprints, privacy risks, and candidate schemas."""
    parser = _DomSignalParser()
    parser.feed(html[:1_500_000])

    title = " ".join("".join(parser.title_parts).split())[:160]
    detected_trackers: list[dict[str, str]] = []
    corpus = f"{html}\n" + "\n".join(parser.script_srcs)
    for name, category, privacy_risk, pattern in _TRACKER_SIGNATURES:
        if pattern.search(corpus):
            detected_trackers.append(
                {
                    "tracker": name,
                    "category": category,
                    "privacy_risk": privacy_risk,
                }
            )

    consent_gate_detected = bool(_CMP_RE.search(corpus))
    autocapture_risk_detected = bool(_AUTOCAPTURE_RE.search(corpus))

    seen_events: set[str] = set()
    candidate_schemas: list[dict[str, Any]] = []
    for label, href in parser.interactive_labels:
        ev_name = _to_candidate_event_name(label)
        if ev_name in seen_events:
            continue
        seen_events.add(ev_name)
        candidate_schemas.append(
            {
                "event_name": ev_name,
                "version": 1,
                "source_cta_label": label,
                "target_href_path": urlparse(href).path if href else "/",
                "recommended_schema": {
                    "type": "object",
                    "additionalProperties": False,
                    "required": ["surface", "cta_variant"],
                    "properties": {
                        "surface": {"type": "string", "enum": ["hero", "nav", "pricing", "footer", "inline"]},
                        "cta_variant": {"type": "string", "maxLength": 48},
                    },
                },
            }
        )
        if len(candidate_schemas) >= 8:
            break

    return {
        "engine": "HawkAudit-Web",
        "audited_url": url,
        "title": title or "(Untitled document)",
        "meta_description": parser.meta_description,
        "canonical_url": parser.canonical_url,
        "external_script_count": len(parser.script_srcs),
        "form_count": parser.form_count,
        "json_ld_blocks": parser.json_ld_count,
        "detected_trackers": detected_trackers,
        "privacy_hygiene": {
            "consent_gate_detected": consent_gate_detected,
            "autocapture_risk_detected": autocapture_risk_detected,
            "third_party_tracker_count": len([t for t in detected_trackers if t["tracker"] != "MetricHawk SDK"]),
            "recommendation": (
                "Replace autocapture/session-replay tags with explicit fail-closed MetricHawk contracts."
                if autocapture_risk_detected
                else "Ensure host consent gating stays fail-closed prior to telemetry emission."
            ),
        },
        "candidate_schemas": candidate_schemas,
    }


def fetch_and_audit_public_url(url: str, *, timeout_seconds: float = 8.0) -> dict[str, Any]:
    """Fetch a public URL after SSRF & robots.txt verification and audit its DOM/tracking footprint."""
    safe_url = validate_public_http_url(url)
    parsed = urlparse(safe_url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    user_agent = "MetricHawk-Audit/1.0 (+https://metrichawk.vercel.app/security)"

    rp = robotparser.RobotFileParser()
    try:
        with httpx.Client(timeout=min(4.0, timeout_seconds), follow_redirects=False) as client:
            r_resp = client.get(robots_url, headers={"User-Agent": user_agent})
            if r_resp.status_code == 200:
                rp.parse(r_resp.text.splitlines())
                if not rp.can_fetch(user_agent, safe_url):
                    raise ValueError(f"Disallowed by site robots.txt for {parsed.netloc}")
    except httpx.HTTPError:
        # Unreachable robots.txt treats public root as inspectable unless unreachable below
        pass

    with httpx.Client(timeout=timeout_seconds, follow_redirects=True, max_redirects=3) as client:
        resp = client.get(safe_url, headers={"User-Agent": user_agent, "Accept": "text/html,application/xhtml+xml"})
        # Re-check final redirected destination host against SSRF guard
        validate_public_http_url(str(resp.url))
        resp.raise_for_status()
        html = resp.text[:1_500_000]

    return audit_html_instrumentation(url=str(resp.url), html=html)
