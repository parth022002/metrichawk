export type SafeScalar = string | number | boolean | null;
export type SafeValue = SafeScalar | SafeProperties | SafeValue[];
export interface SafeProperties {
  [key: string]: SafeValue;
}

export interface MetricHawkEvent {
  event_id: string;
  event_name: string;
  event_version: number;
  occurred_at: string;
  anonymous_id?: string;
  user_id?: string;
  session_id?: string;
  event_properties: SafeProperties;
  context: { sdk_version: string; platform: string; app_version?: string };
  consent: { analytics: boolean };
}

export interface MetricHawkClientOptions {
  ingestionUrl: string;
  writeKey: string;
  platform?: string;
  appVersion?: string;
  batchSize?: number;
  maxBatchBytes?: number;
  maxRetries?: number;
  maxRetryDurationMs?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  sessionTimeoutMs?: number;
  maxQueueSize?: number;
  fetcher?: typeof fetch;
}

export interface MetricHawkServerClientOptions {
  ingestionUrl: string;
  writeKey: string;
  platform?: string;
  appVersion?: string;
  signRequests?: boolean;
  maxRetries?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  fetcher?: typeof fetch;
}

export interface IngestionResult {
  accepted: number;
  duplicates: number;
  rejected: number;
  results: Array<{ event_id: string; status: "accepted" | "duplicate" | "rejected"; code?: string | null }>;
}

export interface SdkStats {
  queued: number;
  accepted: number;
  duplicates: number;
  rejected: number;
  dropped: number;
}

const SDK_VERSION = "0.2.0";
const EVENT_NAME = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;
const DENIED_KEYS = new Set([
  "password",
  "token",
  "authorization",
  "email",
  "phone",
  "mobile",
  "name",
  "full_name",
  "address",
  "document_text",
  "document_text",
  "prompt",
  "message_body",
  "content",
  "clipboard",
  "secret",
  "api_key",
  "access_token",
]);

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const JWT_RE = /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/;

function assertSafeProperties(value: unknown, path = "event_properties"): asserts value is SafeProperties {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertSafeProperties(item, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      if (DENIED_KEYS.has(key.trim().toLowerCase())) {
        throw new Error(`Property '${path}.${key}' is not permitted in analytics payloads.`);
      }
      assertSafeProperties(nested, `${path}.${key}`);
    }
    return;
  }
  if (typeof value === "string") {
    if (EMAIL_RE.test(value) || JWT_RE.test(value)) {
      throw new Error(`Value at '${path}' appears to contain PII or credentials and is blocked.`);
    }
  }
}

function makeId(): string {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error("crypto.randomUUID is required; use a secure modern runtime.");
  }
  return globalThis.crypto.randomUUID();
}

const MAX_INGEST_BYTES = 262_144;
const MAX_RETRY_DURATION_MS = 15 * 60 * 1000;
const TEXT_ENCODER = new TextEncoder();

export async function signIngestionPayload(
  writeKey: string,
  timestampSeconds: number | string,
  bodyJson: string,
): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto SubtleCrypto is required to compute HMAC request signatures.");
  }
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    TEXT_ENCODER.encode(writeKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    TEXT_ENCODER.encode(`${timestampSeconds}.${bodyJson}`),
  );
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `v1=${hex}`;
}

export class MetricHawkClient {
  private readonly options: Required<Omit<MetricHawkClientOptions, "fetcher" | "appVersion">> & {
    appVersion?: string;
    fetcher: typeof fetch;
  };
  private queue: MetricHawkEvent[] = [];
  private analyticsConsent = false;
  private anonymousId: string;
  private userId?: string;
  private sessionId: string;
  private lastActivityMs: number;
  private stats = { accepted: 0, duplicates: 0, rejected: 0, dropped: 0 };

  constructor(options: MetricHawkClientOptions) {
    if (!options.ingestionUrl.startsWith("https://") && !options.ingestionUrl.startsWith("http://localhost") && !options.ingestionUrl.startsWith("http://127.0.0.1")) {
      throw new Error("Use HTTPS for ingestion outside localhost development.");
    }
    this.options = {
      platform: options.platform ?? "web",
      appVersion: options.appVersion,
      batchSize: Math.min(100, Math.max(1, options.batchSize ?? 20)),
      maxBatchBytes: Math.min(MAX_INGEST_BYTES, Math.max(1024, options.maxBatchBytes ?? MAX_INGEST_BYTES)),
      maxRetries: Math.min(8, Math.max(0, options.maxRetries ?? 8)),
      maxRetryDurationMs: options.maxRetryDurationMs ?? MAX_RETRY_DURATION_MS,
      baseBackoffMs: options.baseBackoffMs ?? 500,
      maxBackoffMs: options.maxBackoffMs ?? 30_000,
      sessionTimeoutMs: options.sessionTimeoutMs ?? 30 * 60 * 1000,
      maxQueueSize: options.maxQueueSize ?? 500,
      ingestionUrl: options.ingestionUrl.replace(/\/$/, ""),
      writeKey: options.writeKey,
      fetcher: options.fetcher ?? fetch,
    };
    this.anonymousId = `anon_${makeId()}`;
    this.sessionId = `ses_${makeId()}`;
    this.lastActivityMs = Date.now();
  }

  private refreshSession(): void {
    const now = Date.now();
    if (now - this.lastActivityMs > this.options.sessionTimeoutMs) {
      this.sessionId = `ses_${makeId()}`;
    }
    this.lastActivityMs = now;
  }

  setConsent(consent: { analytics: boolean }): void {
    this.analyticsConsent = Boolean(consent.analytics);
    if (!this.analyticsConsent) {
      this.stats.dropped += this.queue.length;
      this.queue = [];
    }
  }

  identify(pseudonymousUserId: string): void {
    if (!pseudonymousUserId || pseudonymousUserId.length > 120) {
      throw new Error("identify() requires a host-generated pseudonymous ID (max 120 chars).");
    }
    if (EMAIL_RE.test(pseudonymousUserId)) {
      throw new Error("identify() requires a pseudonymous ID, not an email address.");
    }
    this.userId = pseudonymousUserId;
  }

  reset(): void {
    this.userId = undefined;
    this.anonymousId = `anon_${makeId()}`;
    this.sessionId = `ses_${makeId()}`;
    this.lastActivityMs = Date.now();
    this.queue = [];
  }

  getStats(): SdkStats {
    return {
      queued: this.queue.length,
      ...this.stats,
    };
  }

  async track(eventName: string, properties: SafeProperties = {}, eventVersion = 1): Promise<void> {
    if (!this.analyticsConsent) return;
    if (!EVENT_NAME.test(eventName)) throw new Error("eventName must be snake_case.");
    if (!Number.isInteger(eventVersion) || eventVersion < 1) throw new Error("eventVersion must be a positive integer.");
    assertSafeProperties(properties);

    this.refreshSession();

    if (this.queue.length >= this.options.maxQueueSize) {
      this.queue.shift();
      this.stats.dropped += 1;
    }

    this.queue.push({
      event_id: makeId(),
      event_name: eventName,
      event_version: eventVersion,
      occurred_at: new Date().toISOString(),
      anonymous_id: this.anonymousId,
      ...(this.userId ? { user_id: this.userId } : {}),
      session_id: this.sessionId,
      event_properties: properties,
      context: {
        sdk_version: SDK_VERSION,
        platform: this.options.platform,
        ...(this.options.appVersion ? { app_version: this.options.appVersion } : {}),
      },
      consent: { analytics: this.analyticsConsent },
    });
    if (this.queue.length >= this.options.batchSize) await this.flush();
  }

  private sliceBatchByLimits(): MetricHawkEvent[] {
    const selected: MetricHawkEvent[] = [];
    for (const ev of this.queue) {
      if (selected.length >= this.options.batchSize) break;
      const candidate = [...selected, ev];
      const byteLength = TEXT_ENCODER.encode(JSON.stringify({ events: candidate })).length;
      if (byteLength > this.options.maxBatchBytes) {
        if (selected.length === 0) {
          this.queue.shift();
          this.stats.dropped += 1;
          throw new Error("Single event payload exceeds maxBatchBytes ceiling.");
        }
        break;
      }
      selected.push(ev);
    }
    return selected;
  }

  async flush(): Promise<IngestionResult | null> {
    if (!this.analyticsConsent || this.queue.length === 0) return null;
    const batch = this.sliceBatchByLimits();
    if (batch.length === 0) return null;
    let lastError: unknown;
    const startMs = Date.now();

    for (let attempt = 0; attempt <= this.options.maxRetries; attempt += 1) {
      try {
        const response = await this.options.fetcher(`${this.options.ingestionUrl}/api/v1/ingest/events`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.options.writeKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ events: batch }),
        });

        if (response.status === 429) {
          const retryHeader = Number(response.headers?.get?.("Retry-After") ?? "1");
          const waitMs = Math.min(this.options.maxBackoffMs, Math.max(250, retryHeader * 1000));
          lastError = new Error("MetricHawk rate limited (429).");
          if (attempt < this.options.maxRetries && Date.now() - startMs + waitMs <= this.options.maxRetryDurationMs) {
            await new Promise((resolve) => setTimeout(resolve, waitMs));
            continue;
          }
          break;
        }

        if (!response.ok) {
          const error = new Error(`MetricHawk ingestion failed (${response.status}).`);
          if (response.status >= 400 && response.status < 500) {
            const sentIds = new Set(batch.map((event) => event.event_id));
            this.queue = this.queue.filter((event) => !sentIds.has(event.event_id));
            this.stats.dropped += batch.length;
            throw error;
          }
          lastError = error;
        } else {
          const result = (await response.json()) as IngestionResult;
          const sentIds = new Set(batch.map((event) => event.event_id));
          this.queue = this.queue.filter((event) => !sentIds.has(event.event_id));
          this.stats.accepted += result.accepted;
          this.stats.duplicates += result.duplicates;
          this.stats.rejected += result.rejected;
          return result;
        }
      } catch (error) {
        lastError = error;
        if (error instanceof Error && /\(4\d\d\)/.test(error.message)) break;
      }

      if (attempt < this.options.maxRetries) {
        const exp = Math.min(this.options.maxBackoffMs, this.options.baseBackoffMs * 2 ** attempt);
        const jitter = 0.8 + Math.random() * 0.4; // ±20% jitter
        const sleepMs = Math.round(exp * jitter);
        if (Date.now() - startMs + sleepMs > this.options.maxRetryDurationMs) break;
        await new Promise((resolve) => setTimeout(resolve, sleepMs));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("MetricHawk ingestion failed.");
  }
}

export class MetricHawkServerClient {
  private readonly options: Required<Omit<MetricHawkServerClientOptions, "fetcher" | "appVersion">> & {
    appVersion?: string;
    fetcher: typeof fetch;
  };

  constructor(options: MetricHawkServerClientOptions) {
    if (!options.ingestionUrl.startsWith("https://") && !options.ingestionUrl.startsWith("http://localhost") && !options.ingestionUrl.startsWith("http://127.0.0.1")) {
      throw new Error("Use HTTPS for server ingestion outside localhost development.");
    }
    this.options = {
      ingestionUrl: options.ingestionUrl.replace(/\/$/, ""),
      writeKey: options.writeKey,
      platform: options.platform ?? "server_node",
      appVersion: options.appVersion,
      signRequests: options.signRequests ?? true,
      maxRetries: Math.min(8, Math.max(0, options.maxRetries ?? 3)),
      baseBackoffMs: options.baseBackoffMs ?? 250,
      maxBackoffMs: options.maxBackoffMs ?? 5_000,
      fetcher: options.fetcher ?? fetch,
    };
  }

  async trackServerEvent(input: {
    userId: string;
    eventName: string;
    eventProperties?: SafeProperties;
    eventVersion?: number;
    consentGranted?: boolean;
  }): Promise<IngestionResult> {
    if (!input.consentGranted) {
      throw new Error("Server telemetry failed closed: analytics consent must be explicitly granted.");
    }
    if (!EVENT_NAME.test(input.eventName)) throw new Error("eventName must be snake_case.");
    if (EMAIL_RE.test(input.userId)) throw new Error("userId must be a pseudonymous identifier.");
    const props = input.eventProperties ?? {};
    assertSafeProperties(props);

    const payload: MetricHawkEvent = {
      event_id: makeId(),
      event_name: input.eventName,
      event_version: input.eventVersion ?? 1,
      occurred_at: new Date().toISOString(),
      user_id: input.userId,
      event_properties: props,
      context: {
        sdk_version: SDK_VERSION,
        platform: this.options.platform,
        ...(this.options.appVersion ? { app_version: this.options.appVersion } : {}),
      },
      consent: { analytics: true },
    };
    return this.sendBatch([payload]);
  }

  async sendBatch(events: MetricHawkEvent[]): Promise<IngestionResult> {
    if (events.length === 0 || events.length > 100) {
      throw new Error("Batch must contain between 1 and 100 events.");
    }
    const bodyJson = JSON.stringify({ events });
    if (TEXT_ENCODER.encode(bodyJson).length > MAX_INGEST_BYTES) {
      throw new Error("Server batch exceeds 256 KB ceiling.");
    }

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.options.writeKey}`,
      "Content-Type": "application/json",
    };
    if (this.options.signRequests) {
      const ts = Math.floor(Date.now() / 1000);
      headers["X-MetricHawk-Timestamp"] = String(ts);
      headers["X-MetricHawk-Signature"] = await signIngestionPayload(this.options.writeKey, ts, bodyJson);
    }

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.options.maxRetries; attempt += 1) {
      const response = await this.options.fetcher(`${this.options.ingestionUrl}/api/v1/ingest/events`, {
        method: "POST",
        headers,
        body: bodyJson,
      });
      if (response.ok) return (await response.json()) as IngestionResult;
      lastError = new Error(`MetricHawk server ingestion failed (${response.status}).`);
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        throw lastError;
      }
      if (attempt < this.options.maxRetries) {
        const exp = Math.min(this.options.maxBackoffMs, this.options.baseBackoffMs * 2 ** attempt);
        await new Promise((r) => setTimeout(r, exp));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("MetricHawk server ingestion failed.");
  }
}
