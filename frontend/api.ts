import type { AppSettings, ProxyLogRecord, DeadKeyRecord } from "../shared/types";

export interface ApiResponse<T = any> {
  ok?: boolean;
  error?: string;
  data?: T;
  [key: string]: any;
}

let mockCache: any = null;
async function getMockData() {
  if (mockCache) return mockCache;
  try {
    const res = await fetch("/mock.json");
    mockCache = await res.json();
    return mockCache;
  } catch {
    return null;
  }
}

export function isMockMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).has("mock");
  } catch {
    return false;
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  if (isMockMode()) {
    const mock = await getMockData();
    if (mock) {
      if (path.startsWith("/api/settings")) {
        if (options.method === "POST") {
          let body: any = {};
          try {
            body = JSON.parse(options.body as string);
          } catch {
            return { ok: false, error: "Invalid JSON" } as any;
          }
          const providers = body.providers || [];
          for (let i = 0; i < providers.length; i++) {
            const p = providers[i];
            const keys = (p.keys || "").split("\n").map((k: string) => k.trim()).filter(Boolean);
            if (keys.length > 999) {
              return { ok: false, error: `providers[${i}] 最多只能保存 999 个 API Key（当前 ${keys.length} 个）` } as any;
            }
            if (!keys.length) {
              return { ok: false, error: `providers[${i}] 没有任何 API Key；至少要保留一把` } as any;
            }
            const models = (p.models || "").split(/[\n,]+/).map((m: string) => m.trim()).filter(Boolean);
            if (models.length > 999) {
              return { ok: false, error: `providers[${i}] 最多只能保存 999 个模型（当前 ${models.length} 个）` } as any;
            }
            if (!models.length) {
              return { ok: false, error: `providers[${i}] 没有任何模型；至少要保留一个模型` } as any;
            }
          }
          mock.settings = { ...mock.settings, ...body, version: (mock.settings?.version || 0) + 1 };
          mock._proxyProviders = null;
          return { ok: true, version: mock.settings.version, storage_backend: "d1" } as any;
        }
        return { ok: true, settings: mock.settings, storage_backend: "d1" } as any;
      }
      if (path.startsWith("/api/results")) {
        const url = new URL(path, "http://localhost");
        const fp = url.searchParams.get("fp");
        let item = fp && mock.results ? mock.results[fp] : null;
        if (!item && mock.results) {
          item = Object.values(mock.results)[0] as any;
        }
        return { ok: true, ...(item || { exists: false }) } as any;
      }
      if (path.startsWith("/api/dead-keys")) {
        if (options.method === "DELETE") {
          let toDelete: string[] = [];
          if (options.body) {
            try {
              const b = JSON.parse(options.body as string);
              if (Array.isArray(b.ids)) toDelete = b.ids.map(String);
              else if (b.id != null) toDelete = [String(b.id)];
            } catch {}
          } else {
            const url = new URL(path, "http://localhost");
            toDelete = url.searchParams.getAll("id").map(String);
          }
          if (mock.dead_keys && toDelete.length) {
            mock.dead_keys = mock.dead_keys.filter(
              (dk: any) => !toDelete.includes(String(dk.id)),
            );
          }
          return { ok: true, deleted: toDelete.length, dead_keys: mock.dead_keys || [] } as any;
        }
        return { ok: true, dead_keys: mock.dead_keys || [] } as any;
      }
      if (!mock._proxyProviders) {
        mock._proxyProviders = (mock.settings?.providers || []).map((p: any, idx: number) => ({
          fp: `mock-fp-${idx}`,
          alias: p.alias || `provider-${idx}`,
          provider_type: p.provider_type,
          api_base: p.api_base,
          enabled: p.enabled !== false,
          test_model: (p.models || "").split(/[\n,]+/)[0]?.trim(),
          models: (p.models || "").split(/[\n,]+/).map((m: string) => m.trim()).filter(Boolean),
          keys: (p.keys || "").split("\n").map((k: string, kIdx: number) => {
            const isFailed = idx === 0 && (kIdx === 2 || kIdx === 3);
            return {
              id: kIdx + 1,
              masked: k.length > 9 ? `${k.slice(0, 6)}***${k.slice(-3)}` : k,
              disabled: isFailed,
              fail_count: isFailed ? 3 : 0,
              last_failed_at: isFailed ? Date.now() - 1800000 : null,
              last_error: isFailed ? "401 Incorrect API key provided" : null,
              last_used_at: Date.now() - 3600000,
              synced: true,
            };
          }),
        }));
      }
      if (path.startsWith("/api/proxy/state")) {
        return { ok: true, providers: mock._proxyProviders, proxy_enabled: true } as any;
      }
      if (path.startsWith("/api/proxy/logs")) {
        const url = new URL(path, "http://localhost");
        const idParam = url.searchParams.get("id");
        if (idParam) {
          const numId = Number(idParam);
          const found = (mock.proxy_logs || []).find(
            (r: any) => Number(r.id) === numId,
          );
          return { ok: true, log: found || null } as any;
        }
        return {
          ok: true,
          logs: mock.proxy_logs || [],
          total: (mock.proxy_logs || []).length,
        } as any;
      }
      if (path.startsWith("/api/run-status")) {
        return { ok: true, running: false } as any;
      }
      if (path.startsWith("/api/proxy/test-commit")) {
        return { ok: true, committed: true } as any;
      }
      if (path.startsWith("/api/proxy/test")) {
        return { ok: true, latency_ms: 120, status: 200 } as any;
      }
      if (path.startsWith("/api/proxy/recover")) {
        let alias: string | null = null;
        if (options.body) {
          try {
            alias = JSON.parse(options.body as string)?.alias;
          } catch {}
        }
        if (mock._proxyProviders) {
          for (const prov of mock._proxyProviders) {
            if (!alias || prov.alias === alias) {
              for (const k of prov.keys) {
                k.disabled = false;
                k.fail_count = 0;
                k.last_error = null;
              }
            }
          }
        }
        return { ok: true } as any;
      }
      if (path.startsWith("/api/proxy/disable")) {
        if (options.body && mock._proxyProviders) {
          try {
            const { alias, id, key_id, disabled } = JSON.parse(options.body as string);
            const targetId = id ?? key_id;
            for (const prov of mock._proxyProviders) {
              if (!alias || prov.alias === alias) {
                const k = prov.keys.find((key: any) => key.id === targetId);
                if (k) {
                  k.disabled = disabled !== false;
                }
              }
            }
          } catch {}
        }
        return { ok: true } as any;
      }
      if (path.startsWith("/api/login") || path.startsWith("/api/logout")) {
        return { ok: true } as any;
      }
    }
  }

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
    if (!res.ok && !json.error) {
      json.error = res.statusText || `HTTP ${res.status}`;
    }
    return json;
  }
  return { ok: res.ok, status: res.status } as any;
}

export const api = {
  getSettings: () => apiRequest<{ settings: AppSettings; storage_backend: string }>("/api/settings"),
  saveSettings: (payload: any) =>
    apiRequest<{ ok: boolean; version: number; storage_backend: string }>("/api/settings", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getResults: (fp: string) => apiRequest(`/api/results?fp=${encodeURIComponent(fp)}`),
  getRunStatus: () => apiRequest<{ running: boolean; started_at?: number }>("/api/run-status"),
  getDeadKeys: () => apiRequest<{ dead_keys: DeadKeyRecord[] }>("/api/dead-keys"),
  deleteDeadKey: (idOrIds: string | number | (string | number)[]) => {
    if (Array.isArray(idOrIds)) {
      return apiRequest("/api/dead-keys", {
        method: "DELETE",
        body: JSON.stringify({ ids: idOrIds }),
      });
    }
    return apiRequest(`/api/dead-keys?id=${encodeURIComponent(idOrIds)}`, {
      method: "DELETE",
    });
  },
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
  getProxyLogDetail: (id: number | string) =>
    apiRequest<{ log: ProxyLogRecord }>(
      `/api/proxy/logs?id=${encodeURIComponent(String(id))}`,
    ),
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
