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

  const handleFilter = () => {
    onRefresh({
      alias: filterAlias.trim() || undefined,
      status: filterStatus.trim() || undefined,
      model: filterModel.trim() || undefined,
      key: filterKey.trim() || undefined,
    });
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

      <div class="filter-panel" id="logs-filter-panel">
        <div class="filter-row">
          <input
            id="logs-f-alias"
            type="text"
            class="input-text"
            placeholder="筛选供应商别名"
            value={filterAlias}
            onInput={(e) => setFilterAlias((e.target as HTMLInputElement).value)}
          />
          <input
            id="logs-f-status"
            type="text"
            class="input-text"
            placeholder="筛选状态码"
            value={filterStatus}
            onInput={(e) => setFilterStatus((e.target as HTMLInputElement).value)}
          />
          <input
            id="logs-f-model"
            type="text"
            class="input-text"
            placeholder="筛选模型"
            value={filterModel}
            onInput={(e) => setFilterModel((e.target as HTMLInputElement).value)}
          />
          <input
            id="logs-f-key"
            type="text"
            class="input-text"
            placeholder="筛选密钥"
            value={filterKey}
            onInput={(e) => setFilterKey((e.target as HTMLInputElement).value)}
          />
          <button type="button" class="btn btn-secondary" onClick={handleFilter}>
            套用筛选
          </button>
        </div>
      </div>

      <div class="table-wrap">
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
            {logs.length === 0 ? (
              <tr>
                <td colSpan={8} class="text-center muted">
                  尚无请求纪录。
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id}>
                  <td class="logs-time-col">
                    {log.ts ? new Date(log.ts).toLocaleTimeString() : "-"}
                  </td>
                  <td class="logs-alias-col">{log.alias || "-"}</td>
                  <td class="logs-status-col">
                    <span
                      class={`badge ${
                        log.status >= 200 && log.status < 300
                          ? "badge-success"
                          : "badge-danger"
                      }`}
                    >
                      {log.status}
                    </span>
                  </td>
                  <td class="logs-model-col">{log.model || "-"}</td>
                  <td class="logs-key-col font-mono">
                    {maskKey(log.api_key || "")}
                  </td>
                  <td class="logs-latency-col">
                    {log.duration_ms ? `${log.duration_ms}ms` : "-"}
                  </td>
                  <td class="logs-stream-col">{log.stream ? "SSE" : "否"}</td>
                  <td class="logs-action-col">
                    <button
                      type="button"
                      class="btn btn-xs btn-ghost"
                      onClick={() => setSelectedLog(log)}
                    >
                      查看
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div class="pagination-info muted">共 {total} 笔记录</div>

      {selectedLog && (
        <Dialog
          id="logdetail-overlay"
          isOpen={!!selectedLog}
          onClose={() => setSelectedLog(null)}
          title="请求详情"
        >
          <div class="logdetail-route-box font-mono">
            {selectedLog.method} {selectedLog.path}
          </div>
          <div class="logdetail-meta-grid">
            <div class="logdetail-meta-item">
              <span class="logdetail-meta-label">供应商:</span>
              <span class="logdetail-meta-val">{selectedLog.alias} ({selectedLog.provider_type})</span>
            </div>
            <div class="logdetail-meta-item">
              <span class="logdetail-meta-label">状态码:</span>
              <span class="logdetail-meta-val">{selectedLog.status}</span>
            </div>
            <div class="logdetail-meta-item">
              <span class="logdetail-meta-label">模型:</span>
              <span class="logdetail-meta-val">{selectedLog.model || "-"}</span>
            </div>
            <div class="logdetail-meta-item">
              <span class="logdetail-meta-label">密钥:</span>
              <span class="logdetail-meta-val font-mono">{maskKey(selectedLog.api_key)}</span>
            </div>
            <div class="logdetail-meta-item">
              <span class="logdetail-meta-label">耗时:</span>
              <span class="logdetail-meta-val">{selectedLog.duration_ms}ms (TTFB: {selectedLog.ttfb_ms || "-"}ms)</span>
            </div>
            <div class="logdetail-meta-item">
              <span class="logdetail-meta-label">边缘节点:</span>
              <span class="logdetail-meta-val">{selectedLog.colo || "-"}</span>
            </div>
          </div>
          {selectedLog.error && (
            <div class="form-error" role="alert">
              {selectedLog.error}
            </div>
          )}
          {selectedLog.req_body && (
            <div class="logdetail-section">
              <div class="logdetail-section-head">请求内容</div>
              <pre class="font-mono textarea-scroll">{selectedLog.req_body}</pre>
            </div>
          )}
          {selectedLog.res_body && (
            <div class="logdetail-section">
              <div class="logdetail-section-head">响应内容</div>
              <pre class="font-mono textarea-scroll">{selectedLog.res_body}</pre>
            </div>
          )}
        </Dialog>
      )}
    </section>
  );
}
