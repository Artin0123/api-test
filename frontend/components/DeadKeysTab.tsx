import { useState, useRef } from "preact/hooks";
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

export function DeadKeysTab({
  deadKeys,
  onDelete,
  onBulkDelete,
}: DeadKeysTabProps) {
  const [selectMode, setSelectMode] = useState(false);
  const [filterHost, setFilterHost] = useState("");
  const [filterCode, setFilterCode] = useState("");
  const [filterKey, setFilterKey] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());
  const [viewingMsg, setViewingMsg] = useState<string | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const datePickerRef = useRef<HTMLInputElement>(null);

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

  const parseDateStr = (raw?: string | number): string => {
    if (!raw) return "";
    const s = String(raw).trim();
    const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
    if (!m) return "";
    return `${m[1]}/${m[2].padStart(2, "0")}/${m[3].padStart(2, "0")}`;
  };

  const filtered = deadKeys.filter((dk) => {
    if (filterHost && dk.provider_host !== filterHost) return false;
    if (filterCode && String(dk.error_code) !== filterCode) return false;
    if (filterKey && !dk.api_key.includes(filterKey)) return false;
    if (filterTo) {
      const recDate = parseDateStr(dk.expired_at || dk.fail_time || dk.created_at);
      const toDate = parseDateStr(filterTo);
      if (recDate && toDate && recDate > toDate) return false;
    }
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

  const handleHeaderBtnClick = () => {
    if (!selectMode) {
      setSelectMode(true);
      return;
    }
    if (selectedIds.size === 0) {
      setSelectMode(false);
      return;
    }
    setIsConfirmOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!selectedIds.size) return;
    onBulkDelete(Array.from(selectedIds));
    setSelectedIds(new Set());
    setIsConfirmOpen(false);
    setSelectMode(false);
  };

  const copy = (val: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(val);
    }
  };

  const formatDate = (val?: string | number) => {
    if (!val) return "-";
    const s = String(val).trim();
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s)) {
      return s
        .replace(/-/g, "/")
        .replace("T", " ")
        .replace(/\.\d+Z?$/, "")
        .replace(/Z$/, "");
    }
    try {
      const d = new Date(val);
      if (Number.isNaN(d.getTime())) return s;
      const pad = (n: number) => String(n).padStart(2, "0");
      return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    } catch {
      return s;
    }
  };

  const errorMessageOf = (dk: DeadKeyRecord) => {
    if (dk.error_message) return dk.error_message;
    if (typeof dk.error_detail === "string") return dk.error_detail;
    if (dk.error_detail && typeof dk.error_detail === "object") {
      return (
        dk.error_detail.message ||
        dk.error_detail.msg ||
        JSON.stringify(dk.error_detail)
      );
    }
    return "";
  };

  const selectedRecords = deadKeys.filter((dk) => selectedIds.has(dk.id));

  let bulkBtnText = "删除密钥";
  if (selectMode) {
    bulkBtnText = selectedIds.size > 0 ? "确认删除" : "取消删除";
  }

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
            aria-pressed={selectMode ? "true" : "false"}
            disabled={filtered.length === 0 && !selectMode}
            onClick={handleHeaderBtnClick}
          >
            {bulkBtnText}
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

        <div class="field dk-filter-field--date">
          <label class="field-label" for="dk-f-to">
            时间早于
          </label>
          <div class="dk-date-wrap">
            <input
              type="text"
              id="dk-f-to"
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
                try {
                  datePickerRef.current?.showPicker?.();
                } catch {
                  datePickerRef.current?.focus();
                }
              }}
            >
              {CALENDAR_SVG}
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div id="dk-empty" class="state-card">
          {deadKeys.length
            ? "没有符合筛选条件的记录。"
            : "尚无失效密钥记录。"}
        </div>
      ) : (
        <div id="dk-table-wrap" class="table-scroll">
          <table class="data-table dk-table">
            <thead>
              <tr>
                <th class="dk-check-col" scope="col">
                  {selectMode ? (
                    <label class="dk-check-label">
                      <input
                        type="checkbox"
                        class="dk-check"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAll}
                      />
                    </label>
                  ) : (
                    "编号"
                  )}
                </th>
                <th class="dk-host-col" scope="col">
                  供应商
                </th>
                <th class="dk-key-col" scope="col">
                  KEY
                </th>
                <th class="dk-date-col" scope="col">
                  失效时间
                </th>
                <th class="dk-code-col" scope="col">
                  状态码
                </th>
                <th class="dk-msg-col" scope="col">
                  错误讯息
                </th>
                <th class="dk-action-col" scope="col">
                  操作
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((dk, idx) => {
                const errMsg = errorMessageOf(dk);
                return (
                  <tr key={dk.id}>
                    <td class="dk-check-col">
                      {selectMode ? (
                        <label class="dk-check-label">
                          <input
                            type="checkbox"
                            class="dk-check"
                            checked={selectedIds.has(dk.id)}
                            onChange={() => toggleSelect(dk.id)}
                          />
                        </label>
                      ) : (
                        <span class="dk-num-cell">{idx + 1}</span>
                      )}
                    </td>
                    <td class="dk-host-col">
                      <span class="dk-host-cell" title={dk.provider_host}>
                        {dk.provider_host}
                      </span>
                    </td>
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
                    <td class="dk-date-col">
                      <span class="dk-date-cell">
                        {formatDate(dk.expired_at || dk.fail_time || dk.created_at)}
                      </span>
                    </td>
                    <td class="dk-code-col">{dk.error_code}</td>
                    <td class="dk-msg-col">
                      <div class="dk-msg-line">
                        <span class="dk-msg" title={errMsg || ""}>
                          {errMsg || "-"}
                        </span>
                        {errMsg && (
                          <button
                            type="button"
                            class="btn btn-ghost btn-xs"
                            onClick={() => setViewingMsg(errMsg)}
                          >
                            查看
                          </button>
                        )}
                      </div>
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
                );
              })}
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

      {/* Dead key bulk-delete confirmation modal */}
      {isConfirmOpen && (
        <Dialog
          id="dkconfirm-overlay"
          isOpen={true}
          onClose={() => setIsConfirmOpen(false)}
          title="确认删除"
          footer={
            <>
              <button
                id="dkconfirm-ok-btn"
                type="button"
                class="btn btn-danger-solid"
                onClick={handleConfirmDelete}
              >
                确认删除
              </button>
              <button
                id="dkconfirm-cancel-btn"
                type="button"
                class="btn btn-ghost"
                onClick={() => setIsConfirmOpen(false)}
              >
                取消
              </button>
            </>
          }
        >
          <p class="dk-confirm-msg">
            确定删除以下 {selectedRecords.length} 笔失效密钥？此操作无法复原。
          </p>
          <ul class="dk-confirm-list">
            {selectedRecords.map((r) => (
              <li key={r.id}>
                <span class="dk-confirm-key">{maskKey(r.api_key)}</span>
                <span class="dk-confirm-host">{r.provider_host}</span>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </section>
  );
}
