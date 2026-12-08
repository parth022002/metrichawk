const API_BASE =
  typeof window === "undefined"
    ? process.env.API_BASE_URL ?? "http://127.0.0.1:8000"
    : process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000";

export interface ApiRequestOptions extends RequestInit {
  authToken?: string | null;
  workspaceId?: string | null;
}

function buildHeaders(authToken?: string | null, workspaceId?: string | null): HeadersInit {
  const result: Record<string, string> = { "Content-Type": "application/json" };
  if (authToken) {
    result.Authorization = `Bearer ${authToken}`;
  } else if (typeof window === "undefined" && process.env.NODE_ENV !== "production" && process.env.DEMO_AUTH_TOKEN) {
    result.Authorization = `Bearer ${process.env.DEMO_AUTH_TOKEN}`;
  }
  if (workspaceId) {
    result["X-Workspace-Id"] = workspaceId;
  }
  return result;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const { authToken, workspaceId, ...fetchOptions } = options;
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...fetchOptions,
      headers: { ...buildHeaders(authToken, workspaceId), ...(fetchOptions.headers ?? {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { detail?: unknown };
        if (typeof body.detail === "string") detail = body.detail;
      } catch {
        // ignore JSON parse failure
      }
      return { ok: false, status: res.status, data: null, error: detail };
    }
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null, error: "API unreachable" };
  }
}

export async function checkApiLive(): Promise<boolean> {
  const res = await apiRequest<{ status?: string }>("/health/live");
  return res.ok;
}
