import hashlib
import hmac
import secrets
import time
import uuid

from metrichawk.core.config import get_settings


def generate_ingestion_key(environment_kind: str = "dev") -> tuple[str, str, str]:
    """Return (raw token, visible prefix, keyed digest); raw token must be shown only once."""
    settings = get_settings()
    if not settings.ingestion_key_pepper:
        raise RuntimeError("INGESTION_KEY_PEPPER must be configured before generating keys")
    key_id = uuid.uuid4().hex[:12]
    secret = secrets.token_urlsafe(32)
    prefix = f"mkh_{environment_kind}_{key_id}"
    raw_token = f"{prefix}.{secret}"
    digest = hmac.new(settings.ingestion_key_pepper.encode(), raw_token.encode(), hashlib.sha256).hexdigest()
    return raw_token, prefix, digest


def verify_ingestion_key(raw_token: str, stored_digest: str) -> bool:
    settings = get_settings()
    if not settings.ingestion_key_pepper:
        return False
    digest = hmac.new(settings.ingestion_key_pepper.encode(), raw_token.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(digest, stored_digest)


def sign_ingestion_request(raw_token: str, timestamp_str: str, body_bytes: bytes) -> str:
    """Compute canonical HMAC-SHA256 signature (`v1=<hex>`) for server-to-server ingestion."""
    message = timestamp_str.encode("utf-8") + b"." + body_bytes
    sig_hex = hmac.new(raw_token.encode("utf-8"), message, hashlib.sha256).hexdigest()
    return f"v1={sig_hex}"


def verify_ingestion_signature(
    *,
    raw_token: str,
    signature_header: str | None,
    timestamp_header: str | None,
    body_bytes: bytes,
    max_skew_seconds: int = 300,
    now_ts: int | None = None,
) -> tuple[bool, str | None]:
    """Verify optional server-side HMAC request signature with strict replay window."""
    if not signature_header or not timestamp_header:
        return False, "MISSING_SIGNATURE_HEADERS"
    try:
        ts_val = int(timestamp_header.strip())
    except ValueError:
        return False, "INVALID_SIGNATURE_TIMESTAMP"

    current = now_ts if now_ts is not None else int(time.time())
    if abs(current - ts_val) > max_skew_seconds:
        return False, "SIGNATURE_TIMESTAMP_EXPIRED"

    expected = sign_ingestion_request(raw_token, str(ts_val), body_bytes)
    if not hmac.compare_digest(signature_header.strip(), expected):
        return False, "INVALID_REQUEST_SIGNATURE"
    return True, None
