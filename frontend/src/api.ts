import type { AppSettings, ProviderConfig, ProxyLogRecord, DeadKeyRecord } from "../../shared/types";

export interface ApiResponse<T = any> {
  ok?: boolean;
  error?: string;
  data?: T;
  [key: string]: any;
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body && typeof options.body === "string") {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = (await res.json()) as ApiResponse<T>;
    return json;
  }
  return { ok: res.ok, status: res.status } as any;
}

export const api = {
  getSettings: () => apiRequest<{ settings: AppSettings; storage_backend: string }>("/api/settings"),
  saveSettings: (payload: any) =>
    apiRequest("/api/settings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getResults: (fp: string) => apiRequest(`/api/results?fp=${encodeURIComponent(fp)}`),
  getDeadKeys: () => apiRequest<{ dead_keys: DeadKeyRecord[] }>("/api/dead-keys"),
  deleteDeadKey: (id: string | number) =>
    apiRequest(`/api/dead-keys?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  getProxyState: (sinceSeq?: number) =>
    apiRequest(
      sinceSeq ? `/api/proxy/state?since_seq=${sinceSeq}` : "/api/proxy/state",
    ),
  testProxyKey: (fp: string, id: number, model?: string) =>
    apiRequest("/api/proxy/test", {
      method: "POST",
      body: JSON.stringify({ fp, id, model, defer_write: true }),
    }),
  commitProxyTests: (fp: string, records: any[]) =>
    apiRequest("/api/proxy/test-commit", {
      method: "POST",
      body: JSON.stringify({ fp, records }),
    }),
  recoverProxyKey: (fp: string, id?: number, all?: boolean) =>
    apiRequest("/api/proxy/recover", {
      method: "POST",
      body: JSON.stringify({ fp, id, all }),
    }),
  disableProxyKey: (fp: string, id: number) =>
    apiRequest("/api/proxy/disable", {
      method: "POST",
      body: JSON.stringify({ fp, id }),
    }),
  getProxyLogs: (params: Record<string, any> = {}) => {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v != null && v !== "") query.set(k, String(v));
    }
    return apiRequest<{ logs: ProxyLogRecord[]; total: number }>(
      `/api/proxy/logs?${query.toString()}`,
    );
  },
  login: (password: string) =>
    apiRequest("/api/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    }),
  logout: () =>
    apiRequest("/api/logout", {
      method: "POST",
    }),
};
