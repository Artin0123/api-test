import { useState } from "preact/hooks";
import { maskKey } from "../../shared/utils";
import { Dialog } from "./Dialog";
import type { ProxyLogRecord } from "../../shared/types";

export interface LogsTabProps {
  logs: ProxyLogRecord[];
  total: number;
  onRefresh: (params?: any) => void;
  onViewDetail?: (log: ProxyLogRecord) => void;
}

export function LogsTab({
  logs,
  total,
  onRefresh,
}: LogsTabProps) {
  const [filterAlias, setFilterAlias] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterModel, setFilterModel] = useState("");
  const [filterKey, setFilterKey] = useState("");
  const [selectedLog, setSelectedLog] = useState<ProxyLogRecord | null>(null);

  const aliases = Array.from(
    new Set(logs.map((l) => l.alias || l.provider_alias).filter(Boolean)),
  );

  const filteredLogs = logs.filter((l) => {
    const alias = l.alias || l.provider_alias || "";
    const status = l.status ?? l.status_code;
    const keyVal = l.key_masked || l.api_key || l.key || "";

    if (filterAlias && alias !== filterAlias) return false;
    if (filterStatus && String(status) !== filterStatus) return false;
    if (
      filterModel &&
      !String(l.model || "")
        .toLowerCase()
        .includes(filterModel.toLowerCase())
    )
      return false;
    if (
      filterKey &&
      !String(keyVal)
        .toLowerCase()
        .includes(filterKey.toLowerCase())
    )
      return false;
    return true;
  });

  const formatTime = (ts?: string | number) => {
    if (!ts) return "-";
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString("zh-TW", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return String(ts);
    }
  };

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
            <option value="200">200</option>
            <option value="400">400</option>
            <option value="401">401</option>
            <option value="429">429</option>
            <option value="500">500</option>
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
      </div>

      {filteredLogs.length === 0 ? (
        <div id="logs-empty" class="state-card">
          尚无请求记录。
        </div>
      ) : (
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
              {filteredLogs.map((log) => {
                const status = log.status ?? log.status_code ?? 0;
                const is2xx = status >= 200 && status < 300;
                const alias = log.alias || log.provider_alias || "";
                const keyDisplay =
                  log.key_masked ||
                  (log.api_key
                    ? maskKey(log.api_key)
                    : log.key
                      ? maskKey(log.key)
                      : "-");
                const latency = log.duration_ms ?? log.latency_ms;
                const isStream = log.stream === 1 || log.is_stream === true;
                const time = log.ts || log.timestamp || log.created_at;

                return (
                  <tr key={log.id}>
                    <td class="logs-time-col">{formatTime(time)}</td>
                    <td class="logs-alias-col">
                      <span class="logs-ellipsis" title={alias}>
                        {alias}
                      </span>
                    </td>
                    <td class="logs-status-col">
                      <span class={`badge ${is2xx ? "badge-ok" : "badge-fail"}`}>
                        {status}
                      </span>
                    </td>
                    <td class="logs-model-col">
                      <span class="logs-ellipsis font-mono" title={log.model || ""}>
                        {log.model || "-"}
                      </span>
                    </td>
                    <td class="logs-key-col">
                      <span class="logs-ellipsis font-mono">{keyDisplay}</span>
                    </td>
                    <td class="logs-latency-col">
                      {latency != null ? `${latency}ms` : "-"}
                    </td>
                    <td class="logs-stream-col">{isStream ? "SSE" : "否"}</td>
                    <td class="logs-action-col">
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs"
                        onClick={() => setSelectedLog(log)}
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
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
            {JSON.stringify(selectedLog, null, 2)}
          </pre>
        </Dialog>
      )}
    </section>
  );
}
