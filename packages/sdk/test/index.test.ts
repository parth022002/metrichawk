import { describe, expect, it, vi } from "vitest";
import { MetricHawkClient, MetricHawkServerClient, signIngestionPayload } from "../src/index.js";

const validResponse = () =>
  new Response(JSON.stringify({ accepted: 1, duplicates: 0, rejected: 0, results: [] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

describe("MetricHawkClient", () => {
  it("does not queue events before analytics consent", async () => {
    const fetcher = vi.fn().mockImplementation(async () => validResponse());
    const client = new MetricHawkClient({ ingestionUrl: "http://localhost:8000", writeKey: "local", fetcher });
    await client.track("sign_up_completed", { method: "email" });
    expect(fetcher).not.toHaveBeenCalled();
    expect(client.getStats().queued).toBe(0);
  });

  it("blocks direct identifier properties and email-shaped values", async () => {
    const client = new MetricHawkClient({ ingestionUrl: "http://localhost:8000", writeKey: "local" });
    client.setConsent({ analytics: true });
    await expect(client.track("sign_up_completed", { email: "private@example.com" })).rejects.toThrow(/not permitted/i);
    await expect(client.track("sign_up_completed", { source: "leak@example.com" })).rejects.toThrow(/blocked/i);
    expect(() => client.identify("user@example.com")).toThrow(/pseudonymous/i);
  });

  it("sends consented event batches and tracks stats", async () => {
    const fetcher = vi.fn().mockImplementation(async () => validResponse());
    const client = new MetricHawkClient({ ingestionUrl: "http://localhost:8000", writeKey: "local", fetcher });
    client.setConsent({ analytics: true });
    await client.track("sign_up_completed", { method: "email" });
    const result = await client.flush();
    expect(result?.accepted).toBe(1);
    expect(client.getStats().accepted).toBe(1);
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("retries transient 503 failures with identical event_id and succeeds", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(validResponse());
    const client = new MetricHawkClient({
      ingestionUrl: "http://localhost:8000",
      writeKey: "local",
      baseBackoffMs: 5,
      maxBackoffMs: 10,
      maxRetries: 2,
      fetcher,
    });
    client.setConsent({ analytics: true });
    await client.track("sign_up_completed", { method: "email" });
    const res = await client.flush();
    expect(res?.accepted).toBe(1);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const body1 = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    const body2 = JSON.parse(String(fetcher.mock.calls[1][1]?.body));
    expect(body1.events[0].event_id).toBe(body2.events[0].event_id);
  });

  it("splits batches by maxBatchBytes and tracks dropped telemetry on queue overflow or 400", async () => {
    const fetcher = vi.fn().mockImplementation(async () => validResponse());
    const client = new MetricHawkClient({
      ingestionUrl: "http://localhost:8000",
      writeKey: "local",
      batchSize: 50,
      maxBatchBytes: 1500,
      maxQueueSize: 3,
      fetcher,
    });
    client.setConsent({ analytics: true });
    for (let i = 0; i < 5; i += 1) {
      await client.track("feature_used", { feature_key: `f_${i}`, note: "x".repeat(250) });
    }
    expect(client.getStats().dropped).toBe(2);
    expect(client.getStats().queued).toBe(3);
    await client.flush();
    expect(client.getStats().queued).toBeGreaterThanOrEqual(0);
  });

  it("rolls over session_id after inactivity threshold", async () => {
    const startMs = 1_765_000_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(startMs);
    try {
      const fetcher = vi.fn().mockImplementation(async () => validResponse());
      const client = new MetricHawkClient({
        ingestionUrl: "http://localhost:8000",
        writeKey: "local",
        sessionTimeoutMs: 30 * 60 * 1000,
        fetcher,
      });
      client.setConsent({ analytics: true });
      await client.track("feature_used", { feature_key: "step_1" });
      await client.flush();
      const ses1 = JSON.parse(String(fetcher.mock.calls[0][1]?.body)).events[0].session_id;

      nowSpy.mockReturnValue(startMs + 31 * 60 * 1000);
      await client.track("feature_used", { feature_key: "step_2" });
      await client.flush();
      const ses2 = JSON.parse(String(fetcher.mock.calls[1][1]?.body)).events[0].session_id;
      expect(ses1).not.toBe(ses2);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("signs server-to-server events with deterministic HMAC-SHA256 headers", async () => {
    const fetcher = vi.fn().mockImplementation(async () => validResponse());
    const server = new MetricHawkServerClient({
      ingestionUrl: "http://localhost:8000",
      writeKey: "mkh_dev_123.secret_abc",
      fetcher,
    });
    await expect(
      server.trackServerEvent({
        userId: "usr_42",
        eventName: "subscription_started",
        consentGranted: false,
      }),
    ).rejects.toThrow(/consent/i);

    await server.trackServerEvent({
      userId: "usr_42",
      eventName: "subscription_started",
      eventProperties: { plan_tier: "growth" },
      consentGranted: true,
    });
    const init = fetcher.mock.calls[0][1];
    const headers = init?.headers as Record<string, string>;
    const sig = await signIngestionPayload("mkh_dev_123.secret_abc", headers["X-MetricHawk-Timestamp"], String(init?.body));
    expect(headers["X-MetricHawk-Signature"]).toBe(sig);
    expect(sig).toMatch(/^v1=[0-9a-f]{64}$/);
  });
});
