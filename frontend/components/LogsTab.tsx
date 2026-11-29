import { useState, useRef, useEffect } from "preact/hooks";
import {
  maskKey,
  formatLogClock,
  formatFullTime,
  formatLogLatency,
  formatPayloadForDisplay,
  parseCutoffMs,
  proxyTimeTitle,
} from "../../shared/utils";
import { Dialog } from "./Dialog";
import { CustomSelect } from "./CustomSelect";
import { CopyButton } from "./CopyButton";
import { CALENDAR_SVG, PAGE_PREV_SVG, PAGE_NEXT_SVG } from "./Icons";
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

  const tableWrapRef = useRef<HTMLDivElement>(null);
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

  const goToPage = (p: number) => {
    const target = Math.max(1, Math.min(p, totalPages));
    setCurrentPage(target);
    setPageInput(String(target));
    tableWrapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const commitPageInput = () => {
    const num = parseInt(pageInput, 10);
    if (Number.isFinite(num)) {
      goToPage(num);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const clearFilters = () => {
    setFilterAlias("");
    setFilterStatus("");
    setFilterKey("");
    setFilterModel("");
    setFilterTo("");
    setCurrentPage(1);
    setPageInput("1");
  };

  const openLogDetail = async (log: ProxyLogRecord) => {
    setSelectedLog(log);
    if (log.id && (!log.req_body || !log.res_body)) {
      setIsLoadingDetail(true);
      try {
        const res = await api.getProxyLogs({ id: log.id });
        if (res?.log) {
          setSelectedLog(res.log);
        }
      } catch {
        // Fallback to basic view
      } finally {
        setIsLoadingDetail(false);
      }
    }
  };

  const pagedLogs = filteredLogs.slice(
    (currentPage - 1) * LOGS_PAGE_SIZE,
    currentPage * LOGS_PAGE_SIZE,
  );

  const aliasOptions = [
    { value: "", label: "全部" },
    ...aliases.map((a) => ({ value: a, label: a })),
  ];

  const statusOptions = [
    { value: "", label: "全部" },
    { value: "ok", label: "2xx 成功" },
    { value: "fail", label: "非 2xx 失败" },
    ...statusCodes.map((s) => ({ value: s, label: s })),
  ];

  return (
    <section class="tab-panel active" id="tab-logs">
      <div class="panel-head">
        <div>
          <h2>请求记录</h2>
          <p class="muted">
            保留最近 1980 笔轮询转发生效与失败明细（即时去敏感化储存）。
          </p>
        </div>
        <div class="panel-head-actions">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            onClick={() => onRefresh()}
          >
            重新载入
          </button>
        </div>
      </div>

      <div class="logs-filter-panel">
        <label class="field logs-filter-field--alias">
          <span class="field-label">供应商</span>
          <CustomSelect
            id="logs-f-alias"
            value={filterAlias}
            options={aliasOptions}
            onChange={(val) => {
              setFilterAlias(val);
              setCurrentPage(1);
            }}
          />
        </label>

        <label class="field logs-filter-field--status">
          <span class="field-label">状态码</span>
          <CustomSelect
            id="logs-f-status"
            value={filterStatus}
            options={statusOptions}
            onChange={(val) => {
              setFilterStatus(val);
              setCurrentPage(1);
            }}
          />
        </label>

        <label class="field logs-filter-field--key">
          <span class="field-label">KEY 筛选</span>
          <input
            type="search"
            id="logs-f-key"
            class="input-text font-mono"
            placeholder="sk-..."
            value={filterKey}
            onInput={(e) => {
              setFilterKey((e.target as HTMLInputElement).value);
              setCurrentPage(1);
            }}
          />
        </label>

        <label class="field logs-filter-field--model">
          <span class="field-label">模型筛选</span>
          <input
            type="search"
            id="logs-f-model"
            class="input-text font-mono"
            placeholder="gpt-4o"
            value={filterModel}
            onInput={(e) => {
              setFilterModel((e.target as HTMLInputElement).value);
              setCurrentPage(1);
            }}
          />
        </label>

        <div class="field logs-filter-field--date">
          <span class="field-label">时间早于</span>
          <div class="dk-date-input-wrap">
            <input
              type="text"
              id="logs-f-to"
              class="input-text font-mono"
              placeholder="YYYY/MM/DD HH:mm:ss"
              value={filterTo}
              onInput={(e) => {
                setFilterTo((e.target as HTMLInputElement).value);
                setCurrentPage(1);
              }}
            />
            <input
              type="datetime-local"
              id="logs-f-to-picker"
              class="dk-date-picker-input"
              ref={datePickerRef}
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                const val = (e.target as HTMLInputElement).value;
                if (val) {
                  const [d, t] = val.split("T");
                  setFilterTo(`${d.replace(/-/g, "/")} ${t || "00:00:00"}`);
                  setCurrentPage(1);
                }
              }}
            />
            <button
              type="button"
              class="dk-date-btn"
              aria-label="选择时间"
              title="选择时间"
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

        {hasActiveFilter && (
          <div class="field logs-filter-actions" style={{ alignSelf: "flex-end" }}>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              onClick={clearFilters}
            >
              重设筛选
            </button>
          </div>
        )}
      </div>

      {filteredLogs.length === 0 ? (
        <div id="logs-empty" class="state-card">
          尚无符合条件的请求记录。
        </div>
      ) : (
        <>
          <div id="logs-table-wrap" class="table-scroll" ref={tableWrapRef}>
            <table class="data-table logs-table">
              <thead>
                <tr>
                  <th class="logs-time-col" scope="col">
                    时间
                  </th>
                  <th class="logs-alias-col" scope="col">
                    供应商
                  </th>
                  <th class="logs-status-col" scope="col">
                    状态码
                  </th>
                  <th class="logs-model-col" scope="col">
                    模型
                  </th>
                  <th class="logs-key-col" scope="col">
                    密钥
                  </th>
                  <th class="logs-latency-col" scope="col">
                    耗时
                  </th>
                  <th class="logs-stream-col" scope="col">
                    串流
                  </th>
                  <th class="logs-action-col" scope="col">
                    详情
                  </th>
                </tr>
              </thead>
              <tbody>
                {pagedLogs.map((log) => {
                  const time = log.ts || log.timestamp || log.created_at;
                  const timeTitle = proxyTimeTitle(time) || formatFullTime(time);
                  const status = log.status ?? log.status_code ?? 0;
                  const is2xx = status >= 200 && status < 300;
                  const alias = log.alias || log.provider_alias || "-";
                  const routeTitle = `${log.method || "POST"} /proxy/${alias}${log.path || ""}`;
                  const modelText = log.model || "-";
                  const keyMask =
                    log.key_masked ||
                    (log.api_key
                      ? maskKey(log.api_key)
                      : log.key
                        ? maskKey(log.key)
                        : "");
                  const plainKey = resolveLogPlainKey(log, providers);
                  const dur =
                    log.duration_ms ?? log.latency_ms ?? log.ttfb_ms;
                  const durText = formatLogLatency(dur);
                  const isStream = !!log.stream;
                  const latencyTitle = isStream
                    ? `TTFB: ${formatLogLatency(log.ttfb_ms)} | 总耗时: ${durText}`
                    : `总耗时: ${durText}`;

                  return (
                    <tr key={log.id || `${time}-${keyMask}`}>
                      <td class="logs-time-col" title={timeTitle}>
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
                            <CopyButton
                              value={plainKey || keyMask}
                              title="复制 KEY"
                            />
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
              <>
                <div class="logdetail-route-box">
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">请求格式</span>
                    <span class="logdetail-meta-val">{route}</span>
                  </div>
                  <div class="logdetail-meta-item">
                    <span class="logdetail-meta-label">请求上游</span>
                    <span class="logdetail-meta-val">
                      <span>{upstreamUrl}</span>
                      {upstreamUrl && upstreamUrl !== "-" && (
                        <CopyButton value={upstreamUrl} title="复制上游网址" />
                      )}
                    </span>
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
                        <CopyButton value={plainKey} title="复制 KEY" />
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
                    {reqFormatted && (
                      <CopyButton value={reqFormatted} title="复制请求内容" />
                    )}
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
                    {resFormatted && (
                      <CopyButton value={resFormatted} title="复制响应内容" />
                    )}
                  </div>
                  {resFormatted ? (
                    <pre class="sample-pre">{resFormatted}</pre>
                  ) : (
                    <p class="muted">（无内容）</p>
                  )}
                </div>
              </>
            );
          })()}
        </Dialog>
      )}
    </section>
  );
}
