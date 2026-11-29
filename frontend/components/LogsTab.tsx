import { useState, useRef, useEffect } from "preact/hooks";
import { maskKey } from "../../shared/utils";
import { Dialog } from "./Dialog";
import { api } from "../api";
import type { ProxyLogRecord, ProviderConfig } from "../../shared/types";

export interface LogsTabProps {
  logs: ProxyLogRecord[];
  total: number;
  providers?: ProviderConfig[];
  onRefresh: (params?: any) => void;
  onViewDetail?: (log: ProxyLogRecord) => void;
}

const LOGS_PAGE_SIZE = 20;

const COPY_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    stroke="currentColor"
    stroke-width="2"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const CALENDAR_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="15"
    height="15"
    stroke="currentColor"
    stroke-width="2"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </svg>
);

const PAGE_PREV_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    stroke="currentColor"
    stroke-width="2"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <polyline points="15 18 9 12 15 6" />
  </svg>
);

const PAGE_NEXT_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    stroke="currentColor"
    stroke-width="2"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <polyline points="9 18 15 12 9 6" />
  </svg>
);

function formatLogClock(ts?: number | string): string {
  const n = Number(ts);
  if (!Number.isFinite(n)) return "-";
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return "-";
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatFullTime(ts?: number | string): string {
  const n = Number(ts);
  if (!Number.isFinite(n)) return "";
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatLogLatency(ms?: number | null): string {
  if (ms == null) return "-";
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return "-";
  if (n < 1000) return `${Math.round(n)}ms`;
  return `${(n / 1000).toFixed(2).replace(/\.?0+$/, "")}s`;
}

function formatPayloadForDisplay(raw?: string | null | object): string {
  if (raw == null || raw === "") return "";
  if (typeof raw === "object") {
    try {
      return JSON.stringify(raw, null, 2);
    } catch {
      return String(raw);
    }
  }
  const str = String(raw).trim();
  if (str.startsWith("{") || str.startsWith("[")) {
    try {
      return JSON.stringify(JSON.parse(str), null, 2);
    } catch {
      return str;
    }
  }
  return str;
}

function parseCutoffMs(dateStr: string): number | null {
  if (!dateStr) return null;
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(dateStr.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  return new Date(y, mo - 1, d, 23, 59, 59, 999).getTime();
}

function resolveLogUpstreamUrl(
  log: ProxyLogRecord,
  providers: ProviderConfig[],
): string {
  if (!log) return "";
  if (log.upstream_url) return log.upstream_url;
  const alias = String(log.alias || log.provider_alias || "").trim();
  const path = String(log.path || "");
  const prov = providers.find(
    (p) => p && String(p.alias || "").trim() === alias,
  );
  const base = String(prov?.api_base || "")
    .trim()
    .replace(/\/+$/, "");
  if (!base) return "";
  const suffix =
    !path || path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
}

function resolveLogPlainKey(
  log: ProxyLogRecord,
  providers: ProviderConfig[],
): string {
  if (log.api_key) return log.api_key;
  if (log.key) return log.key;
  const alias = String(log.alias || log.provider_alias || "").trim();
  const keyMask = log.key_masked || "";
  if (!keyMask) return "";
  const preferred = providers.filter(
    (p) => p && String(p.alias || "").trim() === alias,
  );
  for (const group of [preferred, providers]) {
    for (const p of group) {
      if (!p || typeof p.keys !== "string") continue;
      for (const raw of p.keys.split("\n")) {
        const k = raw.trim();
        if (k && maskKey(k) === keyMask) return k;
      }
    }
  }
  return "";
}

export function LogsTab({
  logs,
  total,
  providers = [],
  onRefresh,
}: LogsTabProps) {
  const [filterAlias, setFilterAlias] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterKey, setFilterKey] = useState("");
  const [filterModel, setFilterModel] = useState("");
  const [filterTo, setFilterTo] = useState("");

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");

  const [selectedLog, setSelectedLog] = useState<ProxyLogRecord | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const datePickerRef = useRef<HTMLInputElement>(null);

  // Distinct aliases from logs + settings providers
  const aliasSet = new Set<string>();
  for (const p of providers) {
    const a = typeof p?.alias === "string" ? p.alias.trim() : "";
    if (a) aliasSet.add(a);
  }
  for (const l of logs) {
    const a = l.alias || l.provider_alias;
    if (a) aliasSet.add(String(a).trim());
  }
  const aliases = Array.from(aliasSet).sort();

  // Distinct statuses
  const statusSet = new Set<string>();
  for (const l of logs) {
    const s = l.status ?? l.status_code;
    if (s != null) statusSet.add(String(s));
  }
  const statusCodes = Array.from(statusSet).sort((a, b) => Number(a) - Number(b));

  const hasActiveFilter = Boolean(
    filterAlias || filterStatus || filterKey || filterModel || filterTo,
  );

  const cutoffMs = parseCutoffMs(filterTo);

  const filteredLogs = logs.filter((l) => {
    const alias = l.alias || l.provider_alias || "";
    const status = l.status ?? l.status_code ?? 0;
    const keyVal =
      l.key_masked ||
      (l.api_key ? maskKey(l.api_key) : l.key ? maskKey(l.key) : "");
    const time = Number(l.ts || l.timestamp || l.created_at || 0);

    if (filterAlias && alias !== filterAlias) return false;
    if (filterStatus) {
      if (filterStatus === "ok") {
        if (status < 200 || status >= 300) return false;
      } else if (filterStatus === "fail") {
        if (status >= 200 && status < 300) return false;
      } else {
        if (String(status) !== filterStatus) return false;
      }
    }
    if (
      filterModel &&
      !String(l.model || "")
        .toLowerCase()
        .includes(filterModel.toLowerCase())
    ) {
      return false;
    }
    if (
      filterKey &&
      !String(keyVal).toLowerCase().includes(filterKey.toLowerCase())
    ) {
      return false;
    }
    if (cutoffMs !== null && time > 0 && time > cutoffMs) {
      return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / LOGS_PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
    setPageInput("1");
  }, [filterAlias, filterStatus, filterKey, filterModel, filterTo]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const goToPage = (p: number) => {
    const target = Math.max(1, Math.min(p, totalPages));
    setCurrentPage(target);
    setPageInput(String(target));
  };

  const commitPageInput = () => {
    const n = parseInt(pageInput, 10);
    if (!Number.isNaN(n)) {
      goToPage(n);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const copy = (val: string) => {
    if (!val) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(val);
    }
  };

  const openLogDetail = async (log: ProxyLogRecord) => {
    setSelectedLog(log);
    // If request and response bodies are already available, no need to re-fetch
    if (log.req_body !== undefined || log.res_body !== undefined) {
      return;
    }
    setIsLoadingDetail(true);
    try {
      const res = await api.getProxyLogDetail(log.id);
      if (res?.ok && res.log) {
        setSelectedLog(res.log);
      }
    } catch {
      // Keep existing log on fetch error
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const pageLogs = filteredLogs.slice(
    (currentPage - 1) * LOGS_PAGE_SIZE,
    currentPage * LOGS_PAGE_SIZE,
  );

  return (
    <section class="tab-panel active" id="tab-logs">
      <div class="panel-head">
        <div>
          <h2>请求记录</h2>
          <p class="muted">
            自动记录经由代理转发的请求详情与串流重组结果（每页 20 笔，最多保留 99 页）。
          </p>
        </div>
      </div>

      <div id="logs-filter-panel" class="dk-filter-panel logs-filter-panel">
        <label class="field logs-filter-field--alias">
          <span class="field-label">供应商</span>
          <select
            id="logs-f-alias"
            class="input-select"
            value={filterAlias}
            onChange={(e) =>
              setFilterAlias((e.target as HTMLSelectElement).value)
            }
          >
            <option value="">全部</option>
            {aliases.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>

        <label class="field logs-filter-field--status">
          <span class="field-label">状态码</span>
          <select
            id="logs-f-status"
            class="input-select"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus((e.target as HTMLSelectElement).value)
            }
          >
            <option value="">全部</option>
            <option value="ok">成功</option>
            <option value="fail">失败</option>
            {statusCodes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label class="field logs-filter-field--key">
          <span class="field-label">Key 搜寻</span>
          <input
            id="logs-f-key"
            type="text"
            class="input-text input-mono"
            placeholder="sk-..."
            autocomplete="off"
            spellcheck={false}
            value={filterKey}
            onInput={(e) =>
              setFilterKey((e.target as HTMLInputElement).value)
            }
          />
        </label>

        <label class="field logs-filter-field--model">
          <span class="field-label">模型搜寻</span>
          <input
            id="logs-f-model"
            type="text"
            class="input-text input-mono"
            placeholder="gpt-4o"
            autocomplete="off"
            spellcheck={false}
            value={filterModel}
            onInput={(e) =>
              setFilterModel((e.target as HTMLInputElement).value)
            }
          />
        </label>

        <div class="field dk-filter-field--date">
          <label class="field-label" for="logs-f-to">
            时间早于
          </label>
          <div class="dk-date-wrap">
            <input
              type="text"
              id="logs-f-to"
              class="input-text dk-date-input"
              inputMode="numeric"
              maxLength={10}
              placeholder="YYYY/MM/DD"
              autoComplete="off"
              spellcheck={false}
              value={filterTo}
              onInput={(e) =>
                setFilterTo((e.target as HTMLInputElement).value)
              }
            />
            <input
              type="date"
              class="dk-date-picker"
              ref={datePickerRef}
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                const val = (e.target as HTMLInputElement).value;
                if (val) setFilterTo(val.replace(/-/g, "/"));
              }}
            />
            <button
              type="button"
              class="dk-date-btn"
              aria-label="选择日期"
              title="选择日期"
              onClick={() => {
                const el = datePickerRef.current;
                if (!el) return;
                if ("showPicker" in el && typeof el.showPicker === "function") {
                  el.showPicker();
                } else {
                  el.click();
                }
              }}
            >
              {CALENDAR_SVG}
            </button>
          </div>
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <div id="logs-empty" class="state-card">
          {hasActiveFilter ? "没有符合筛选条件的请求记录。" : "尚无请求记录。"}
        </div>
      ) : (
        <>
          <div id="logs-table-wrap" class="table-scroll">
            <table class="data-table logs-table">
              <thead>
                <tr>
                  <th scope="col" class="logs-time-col">
                    时间
                  </th>
                  <th scope="col" class="logs-alias-col">
                    供应商
                  </th>
                  <th scope="col" class="logs-status-col">
                    状态码
                  </th>
                  <th scope="col" class="logs-model-col">
                    模型
                  </th>
                  <th scope="col" class="logs-key-col">
                    密钥
                  </th>
                  <th scope="col" class="logs-latency-col">
                    耗时
                  </th>
                  <th scope="col" class="logs-stream-col">
                    串流
                  </th>
                  <th scope="col" class="logs-action-col">
                    详情
                  </th>
                </tr>
              </thead>
              <tbody>
                {pageLogs.map((log) => {
                  const status = log.status ?? log.status_code ?? 0;
                  const is2xx = status >= 200 && status < 300;
                  const alias = log.alias || log.provider_alias || "-";
                  const time = log.ts || log.timestamp || log.created_at;
                  const fullTime = formatFullTime(time);
                  const routeTitle = `${log.method || "POST"} /proxy/${log.alias || ""}${log.path || ""}`;
                  const modelText = log.model || "-";

                  const keyMask =
                    log.key_masked ||
                    (log.api_key
                      ? maskKey(log.api_key)
                      : log.key
                        ? maskKey(log.key)
                        : "");
                  const plainKey = resolveLogPlainKey(log, providers);

                  const dur = log.duration_ms ?? log.latency_ms ?? log.ttfb_ms;
                  const ttfbText = log.stream
                    ? formatLogLatency(log.ttfb_ms)
                    : "-";
                  const durText = formatLogLatency(dur);
                  const latencyTitle = `TTFB: ${ttfbText} · 总耗时: ${durText}`;
                  const isStream = log.stream === 1 || log.stream === true || log.is_stream === true;

                  return (
                    <tr key={log.id}>
                      <td class="logs-time-col" title={fullTime}>
                        {formatLogClock(time)}
                      </td>
                      <td class="logs-alias-col">
                        <span class="logs-ellipsis" title={routeTitle}>
                          {alias}
                        </span>
                      </td>
                      <td class="logs-status-col">
                        <span
                          class={`log-status ${is2xx ? "log-status--ok" : "log-status--fail"}`}
                        >
                          {status}
                        </span>
                      </td>
                      <td class="logs-model-col">
                        <div class="logs-model-line">
                          <span
                            class="logs-model-name"
                            title={modelText}
                          >
                            {modelText}
                          </span>
                        </div>
                      </td>
                      <td class="logs-key-col">
                        {keyMask ? (
                          <div class="dk-key-line">
                            <code class="dk-key-cell" title={keyMask}>
                              {keyMask}
                            </code>
                            {plainKey ? (
                              <button
                                type="button"
                                class="btn btn-ghost btn-xs btn-icon copy-btn"
                                title="复制 KEY"
                                aria-label="复制 KEY"
                                onClick={() => copy(plainKey)}
                              >
                                {COPY_SVG}
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <span class="na">-</span>
                        )}
                      </td>
                      <td class="logs-latency-col" title={latencyTitle}>
                        {durText}
                      </td>
                      <td class="logs-stream-col">{isStream ? "Y" : "N"}</td>
                      <td class="logs-action-col">
                        <button
                          type="button"
                          class="btn btn-ghost btn-xs"
                          onClick={() => openLogDetail(log)}
                        >
                          查看
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div id="logs-pagination" class="proxy-pagination">
            <button
              type="button"
              class="btn btn-secondary btn-sm proxy-page-btn"
              aria-label="上一页"
              disabled={currentPage <= 1}
              onClick={() => goToPage(currentPage - 1)}
            >
              {PAGE_PREV_SVG}
            </button>
            <div class="proxy-page-box">
              <input
                type="text"
                inputMode="numeric"
                maxLength={3}
                class="proxy-page-input"
                value={pageInput}
                onInput={(e) =>
                  setPageInput((e.target as HTMLInputElement).value)
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitPageInput();
                }}
                onBlur={commitPageInput}
              />
              <span class="proxy-page-sep">/</span>
              <span class="proxy-page-total">{totalPages}</span>
            </div>
            <button
              type="button"
              class="btn btn-secondary btn-sm proxy-page-btn"
              aria-label="下一页"
              disabled={currentPage >= totalPages}
              onClick={() => goToPage(currentPage + 1)}
            >
              {PAGE_NEXT_SVG}
            </button>
          </div>
        </>
      )}

      {selectedLog && (
        <Dialog
          isOpen={true}
          onClose={() => setSelectedLog(null)}
          title="请求详情"
          className="modal-panel--wide"
          footer={
            <button
              type="button"
              class="btn btn-ghost"
              onClick={() => setSelectedLog(null)}
            >
              关闭
            </button>
          }
        >
          {(() => {
            const time =
              selectedLog.ts || selectedLog.timestamp || selectedLog.created_at;
            const fullTime = formatFullTime(time) || formatLogClock(time);
            const route = `${selectedLog.method || "POST"} /proxy/${selectedLog.alias || ""}${selectedLog.path || ""}`;
            const upstreamUrl =
              resolveLogUpstreamUrl(selectedLog, providers) || "-";
            const userAgent = selectedLog.user_agent || "-";
            const keyMasked =
              selectedLog.key_masked ||
              (selectedLog.api_key
                ? maskKey(selectedLog.api_key)
                : selectedLog.key
                  ? maskKey(selectedLog.key)
                  : "-");
            const plainKey = resolveLogPlainKey(selectedLog, providers);
            const status =
              selectedLog.status ?? selectedLog.status_code ?? "-";
            const dur =
              selectedLog.duration_ms ??
              selectedLog.latency_ms ??
              selectedLog.ttfb_ms;
            const ttfbText = selectedLog.stream
              ? formatLogLatency(selectedLog.ttfb_ms)
              : "-";
            const durText = formatLogLatency(dur);
            const streamText = selectedLog.stream ? "Y" : "N";

            const reqFormatted = formatPayloadForDisplay(selectedLog.req_body);
            const resFormatted = formatPayloadForDisplay(selectedLog.res_body);

            return (
              <div class="logdetail-content">
                <div class="logdetail-route-box">
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">请求格式</span>
                    <span class="logdetail-meta-val">{route}</span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">请求上游</span>
                    <span class="logdetail-meta-val">{upstreamUrl}</span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">User Agent</span>
                    <span class="logdetail-meta-val">{userAgent}</span>
                  </div>
                </div>

                <div class="logdetail-meta-grid">
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">时间</span>
                    <span class="logdetail-meta-val">{fullTime}</span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">供应商 / 格式</span>
                    <span class="logdetail-meta-val">
                      {`${selectedLog.alias || "-"} (${selectedLog.provider_type || "-"})`}
                    </span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">状态码</span>
                    <span class="logdetail-meta-val">{String(status)}</span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">模型</span>
                    <span class="logdetail-meta-val">
                      {selectedLog.model || "-"}
                    </span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">密钥</span>
                    <span class="logdetail-meta-val">
                      <span>{keyMasked}</span>
                      {plainKey && (
                        <button
                          type="button"
                          class="btn btn-ghost btn-xs btn-icon copy-btn"
                          title="复制 KEY"
                          aria-label="复制 KEY"
                          onClick={() => copy(plainKey)}
                        >
                          {COPY_SVG}
                        </button>
                      )}
                    </span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">TTFB / 总耗时</span>
                    <span class="logdetail-meta-val">
                      {`${ttfbText} / ${durText}`}
                    </span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">串流</span>
                    <span class="logdetail-meta-val">{streamText}</span>
                  </div>
                  {selectedLog.colo ? (
                    <div class="logdetail-meta-item">
                      <span class="logdetail-meta-label">边缘节点</span>
                      <span class="logdetail-meta-val">{selectedLog.colo}</span>
                    </div>
                  ) : null}
                </div>

                <div class="logdetail-section">
                  <div class="logdetail-section-head">
                    <span class="sample-block-label">请求内容</span>
                  </div>
                  {reqFormatted ? (
                    <pre class="sample-pre">{reqFormatted}</pre>
                  ) : (
                    <p class="muted">（无内容）</p>
                  )}
                </div>

                <div class="logdetail-section">
                  <div class="logdetail-section-head">
                    <span class="sample-block-label">响应内容</span>
                  </div>
                  {resFormatted ? (
                    <pre class="sample-pre">{resFormatted}</pre>
                  ) : (
                    <p class="muted">（无内容）</p>
                  )}
                </div>
              </div>
            );
          })()}
        </Dialog>
      )}
    </section>
  );
}
