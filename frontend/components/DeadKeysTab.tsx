import { useState } from "preact/hooks";
import { maskKey } from "../../shared/utils";
import { Dialog } from "./Dialog";
import type { DeadKeyRecord } from "../../shared/types";

export interface DeadKeysTabProps {
  deadKeys: DeadKeyRecord[];
  onDelete: (id: string | number) => void;
  onBulkDelete: (ids: (string | number)[]) => void;
}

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

export function DeadKeysTab({
  deadKeys,
  onDelete,
  onBulkDelete,
}: DeadKeysTabProps) {
  const [filterHost, setFilterHost] = useState("");
  const [filterCode, setFilterCode] = useState("");
  const [filterKey, setFilterKey] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());
  const [viewingMsg, setViewingMsg] = useState<string | null>(null);

  const hosts = Array.from(
    new Set(deadKeys.map((dk) => dk.provider_host).filter(Boolean)),
  );
  const codes = Array.from(
    new Set(
      deadKeys
        .map((dk) => (dk.error_code != null ? String(dk.error_code) : ""))
        .filter(Boolean),
    ),
  );

  const filtered = deadKeys.filter((dk) => {
    if (filterHost && dk.provider_host !== filterHost) return false;
    if (filterCode && String(dk.error_code) !== filterCode) return false;
    if (filterKey && !dk.api_key.includes(filterKey)) return false;
    return true;
  });

  const toggleSelect = (id: string | number) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((dk) => selectedIds.has(dk.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((dk) => dk.id)));
    }
  };

  const handleBulk = () => {
    if (!selectedIds.size) return;
    if (confirm(`确认删除选取的 ${selectedIds.size} 笔失效密钥？`)) {
      onBulkDelete(Array.from(selectedIds));
      setSelectedIds(new Set());
    }
  };

  const copy = (val: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(val);
    }
  };

  const formatDate = (val?: string | number) => {
    if (!val) return "-";
    if (typeof val === "string") return val.replace(/-/g, "/");
    try {
      return new Date(val).toLocaleString("zh-TW", { hour12: false });
    } catch {
      return String(val);
    }
  };

  return (
    <section class="tab-panel active" id="tab-deadkeys">
      <div class="panel-head">
        <div>
          <h2>失效密钥</h2>
          <p class="muted">
            自动记录已失效的 Key、失效时间与供应商回传的错误讯息。
          </p>
        </div>
        <div class="panel-head-actions">
          <button
            id="dk-bulk-del-btn"
            type="button"
            class="btn btn-danger-solid"
            disabled={selectedIds.size === 0}
            onClick={handleBulk}
          >
            删除密钥{selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
          </button>
        </div>
      </div>

      <div id="dk-filter-panel" class="dk-filter-panel">
        <label class="field dk-filter-field--host">
          <span class="field-label">供应商</span>
          <select
            id="dk-f-host"
            class="input-select"
            value={filterHost}
            onChange={(e) =>
              setFilterHost((e.target as HTMLSelectElement).value)
            }
          >
            <option value="">全部</option>
            {hosts.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </label>

        <label class="field dk-filter-field--code">
          <span class="field-label">状态码</span>
          <select
            id="dk-f-code"
            class="input-select"
            value={filterCode}
            onChange={(e) =>
              setFilterCode((e.target as HTMLSelectElement).value)
            }
          >
            <option value="">全部</option>
            {codes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label class="field dk-filter-field--key">
          <span class="field-label">Key 搜寻</span>
          <input
            type="text"
            id="dk-f-key"
            class="input-text input-mono"
            placeholder="sk-..."
            autocomplete="off"
            value={filterKey}
            onInput={(e) =>
              setFilterKey((e.target as HTMLInputElement).value)
            }
          />
        </label>
      </div>

      {filtered.length === 0 ? (
        <div id="dk-empty" class="state-card">
          尚无失效密钥记录。
        </div>
      ) : (
        <div id="dk-table-wrap" class="table-scroll">
          <table class="data-table dk-table">
            <thead>
              <tr>
                <th class="dk-check-col">
                  <label class="dk-check-label">
                    <input
                      type="checkbox"
                      class="dk-check"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                    />
                  </label>
                </th>
                <th class="dk-host-col">供应商</th>
                <th class="dk-code-col">状态码</th>
                <th class="dk-key-col">密钥</th>
                <th class="dk-msg-col">最后错误讯息</th>
                <th class="dk-date-col">纪录时间</th>
                <th class="dk-action-col">操作</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((dk) => (
                <tr key={dk.id}>
                  <td class="dk-check-col">
                    <label class="dk-check-label">
                      <input
                        type="checkbox"
                        class="dk-check"
                        checked={selectedIds.has(dk.id)}
                        onChange={() => toggleSelect(dk.id)}
                      />
                    </label>
                  </td>
                  <td class="dk-host-col">
                    <span class="dk-host-cell" title={dk.provider_host}>
                      {dk.provider_host}
                    </span>
                  </td>
                  <td class="dk-code-col">{dk.error_code}</td>
                  <td class="dk-key-col">
                    <div class="dk-key-line">
                      <span class="dk-key-cell">{maskKey(dk.api_key)}</span>
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs btn-icon copy-btn"
                        title="复制 KEY"
                        aria-label="复制 KEY"
                        onClick={() => copy(dk.api_key)}
                      >
                        {COPY_SVG}
                      </button>
                    </div>
                  </td>
                  <td class="dk-msg-col">
                    <div class="dk-msg-line">
                      <span class="dk-msg" title={dk.error_message || ""}>
                        {dk.error_message || "-"}
                      </span>
                      {dk.error_message && (
                        <button
                          type="button"
                          class="btn btn-ghost btn-xs"
                          onClick={() => setViewingMsg(dk.error_message || null)}
                        >
                          查看
                        </button>
                      )}
                    </div>
                  </td>
                  <td class="dk-date-col">
                    <span class="dk-date-cell">
                      {formatDate(dk.expired_at || dk.fail_time || dk.created_at)}
                    </span>
                  </td>
                  <td class="dk-action-col">
                    <button
                      type="button"
                      class="btn btn-ghost btn-xs"
                      onClick={() => onDelete(dk.id)}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {viewingMsg && (
        <Dialog
          isOpen={true}
          onClose={() => setViewingMsg(null)}
          title="错误讯息详情"
          footer={
            <button
              type="button"
              class="btn btn-ghost"
              onClick={() => setViewingMsg(null)}
            >
              关闭
            </button>
          }
        >
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
            {viewingMsg}
          </pre>
        </Dialog>
      )}
    </section>
  );
}
