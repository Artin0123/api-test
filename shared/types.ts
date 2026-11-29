export type ProviderType = "openai" | "google" | "anthropic";

export interface CustomHeader {
  key: string;
  value: string;
}

/**
 * Storage representation of a configured provider inside AppSettings.
 * `keys` is a newline-delimited string.
 * `models` is a newline- or comma-delimited string.
 * `enabled` defaults to true (p.enabled !== false).
 */
export interface ProviderConfig {
  name?: string;
  provider_type: ProviderType;
  api_base: string;
  keys: string;
  models: string;
  custom_headers?: CustomHeader[];
  extra_body?: string;
  test_path?: string;
  alias?: string;
  enabled?: boolean;
  max_concurrency?: number;
}

export interface AppSettings {
  providers: ProviderConfig[];
  github_url: string;
  discord_webhook_url: string;
  proxy_password: string;
  proxy_fail_threshold: number;
  proxy_max_retries: number;
  proxy_upstream_timeout_ms: number;
  version: number;
  ai_gateway_logs_url?: string;
  ai_gateway_token?: string;
}

export interface KeyStateRow {
  id?: number;
  fp: string;
  api_key: string;
  last_used_at?: number | null;
  fail_count: number;
  disabled: number;
  updated_at: number;
}

export interface DeadKeyRecord {
  id: string | number;
  fp?: string;
  provider_host: string;
  api_key: string;
  error_code: number | null;
  error_message?: string | null;
  error_detail?: Record<string, any> | string | null;
  expired_at?: string | number;
  created_at?: string | number;
  fail_time?: string | number;
}

export interface InvalidGroup {
  error_code: number;
  error_reason: string;
  error_detail: Record<string, any> | null;
  api_keys: string[];
}

export interface ProviderResults {
  fingerprint?: string;
  valid_keys: string[];
  invalid_groups: InvalidGroup[];
  proven_working_models?: string[];
  failed_models?: string[];
  models?: string[];
  timestamp?: number;
}

export interface ProxyKeyItem {
  id: number | null;
  masked: string;
  disabled: boolean;
  fail_count: number;
  last_used_at: number | null;
  synced: boolean;
}

export interface ProxyProviderState {
  fp: string;
  alias: string;
  provider_type: ProviderType;
  api_base: string;
  enabled: boolean;
  test_model?: string;
  models?: string[];
  keys: ProxyKeyItem[];
}

export interface ProxyLogRecord {
  id: number;
  ts: number;
  alias: string;
  provider_type: string;
  method: string;
  path: string;
  model: string | null;
  stream: boolean | number;
  status: number;
  ttfb_ms: number | null;
  duration_ms: number | null;
  key_id: number | null;
  api_key: string | null;
  colo: string | null;
  user_agent: string | null;
  error: string | null;
  req_body: string | null;
  res_body: string | null;
  upstream_url?: string | null;
  // Compatibility fields
  status_code?: number;
  provider_alias?: string;
  latency_ms?: number | null;
  key_masked?: string | null;
  key?: string | null;
  timestamp?: number | string;
  created_at?: number | string;
  is_stream?: boolean;
}
