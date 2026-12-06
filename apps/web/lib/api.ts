const API_BASE_URL = process.env.API_BASE_URL ?? "http://127.0.0.1:8000";

function headers(): HeadersInit {
  const result: Record<string, string> = { "Content-Type": "application/json" };
  // The backend accepts this dev session only when DEMO_AUTH_ENABLED=true and ENVIRONMENT=development.
  if (process.env.NODE_ENV !== "production" && process.env.DEMO_AUTH_TOKEN) {
    result.Authorization = `Bearer ${process.env.DEMO_AUTH_TOKEN}`;
  }
  return result;
}

export async function apiGet<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: "GET",
      headers: headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export interface Overview {
  workspace_id: string;
  product: { id: string; name: string; status: string } | null;
  events: { accepted: number; rejected: number; duplicate: number; late: number | null; unknown: number; missing_property?: number };
  readiness: string;
  message?: string;
  note?: string;
}

export interface QualityItem {
  event_id: string;
  event_name: string;
  status: string;
  severity: string;
  created_at: string;
}

export interface MetricContractItem {
  id: string;
  name: string;
  slug: string;
  owner: string;
  version: number;
  status: string;
  unit: string;
  formula_description: string;
}

export interface ExperimentItem {
  id: string;
  name: string;
  status: string;
  plan_version: number;
  randomization_unit: string;
  created_at: string;
}

export interface DecisionItem {
  id: string;
  experiment_id: string;
  decision: string;
  rationale: string;
  approver_user_id: string;
  owner_user_id: string;
  follow_up_at: string | null;
  created_at: string;
}
