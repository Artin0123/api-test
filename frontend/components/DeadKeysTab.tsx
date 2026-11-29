import { useState, useRef } from "preact/hooks";
import { maskKey, maskKeyMobile, formatDate, parseDateStr, truncate, formatDateFilterInput } from "../../shared/utils";
import { Dialog } from "./Dialog";
import { CustomSelect } from "./CustomSelect";
import { CopyButton } from "./CopyButton";
import { CALENDAR_SVG } from "./Icons";
import type { DeadKeyRecord } from "../../shared/types";

export interface DeadKeysTabProps {
  deadKeys: DeadKeyRecord[];
  onDelete: (id: string | number) => void;
  onBulkDelete: (ids: (string | number)[]) => void;
}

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

  const hostOptions = [
    { value: "", label: "全部" },
    ...hosts.map((h) => ({ value: h, label: h })),
  ];

  const codeOptions = [
    { value: "", label: "全部" },
    ...codes.map((c) => ({ value: c, label: c })),
  ];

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
            aria-pressed={selectMode}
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
          <CustomSelect
            id="dk-f-host"
            value={filterHost}
            options={hostOptions}
            onChange={(h) => setFilterHost(h)}
          />
        </label>

        <label class="field dk-filter-field--code">
          <span class="field-label">状态码</span>
          <CustomSelect
            id="dk-f-code"
            value={filterCode}
            options={codeOptions}
            onChange={(c) => setFilterCode(c)}
          />
        </label>

        <label class="field dk-filter-field--key">
          <span class="field-label">Key 搜寻</span>
          <input
            type="search"
            id="dk-f-key"
            class="input-text input-mono"
            placeholder="sk-..."
            value={filterKey}
            onInput={(e) => setFilterKey((e.target as HTMLInputElement).value)}
          />
        </label>

        <div class="field dk-filter-field--date">
          <label class="field-label" for="dk-f-to">时间早于</label>
          <div class="dk-date-wrap">
            <input
              type="text"
              id="dk-f-to"
              class="input-text dk-date-input"
              inputMode="numeric"
              maxLength={10}
              placeholder="YYYY/MM/DD"
              value={filterTo}
              onKeyDown={(e) => {
                if (
                  e.key === "Backspace" ||
                  e.key === "Delete" ||
                  e.key === "Tab" ||
                  e.key === "Enter" ||
                  e.key === "Escape" ||
                  e.key.startsWith("Arrow") ||
                  e.key === "Home" ||
                  e.key === "End"
                ) {
                  return;
                }
                if (e.ctrlKey || e.metaKey || e.altKey) {
                  return;
                }
                if (/^[0-9\/-]$/.test(e.key)) {
                  return;
                }
                e.preventDefault();
              }}
              onInput={(e: any) => {
                if (e && e.isComposing) return;
                const input = e.target as HTMLInputElement;
                const raw = input.value.normalize("NFKC").replace(/[^\d\/-]/g, "");
                const caret = input.selectionStart ?? raw.length;
                const next = formatDateFilterInput(raw, caret, e?.inputType);
                if (input.value !== next.value) {
                  input.value = next.value;
                }
                setFilterTo(next.value);
                try {
                  input.setSelectionRange(next.caret, next.caret);
                } catch {}
              }}
              onCompositionEnd={(e: any) => {
                const input = e.currentTarget as HTMLInputElement;
                const raw = input.value.normalize("NFKC").replace(/[^\d\/-]/g, "");
                const caret = input.selectionStart ?? raw.length;
                const next = formatDateFilterInput(raw, caret);
                input.value = next.value;
                setFilterTo(next.value);
                try {
                  input.setSelectionRange(next.caret, next.caret);
                } catch {}
              }}
              onPaste={(e: any) => {
                const paste = (e.clipboardData?.getData("text") || "").normalize("NFKC");
                const cleaned = paste.replace(/[^\d\/-]/g, "");
                if (!cleaned) {
                  e.preventDefault();
                }
              }}
              onBlur={(e: any) => {
                const input = e.target as HTMLInputElement;
                const raw = input.value.normalize("NFKC").replace(/[^\d\/-]/g, "");
                const m = /^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/.exec(raw.trim());
                if (m) {
                  const formatted = `${m[1]}/${m[2].padStart(2, "0")}/${m[3].padStart(2, "0")}`;
                  input.value = formatted;
                  setFilterTo(formatted);
                } else if (raw) {
                  const next = formatDateFilterInput(raw, raw.length);
                  input.value = next.value;
                  setFilterTo(next.value);
                }
              }}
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
                if (el && "showPicker" in el && typeof el.showPicker === "function") {
                  el.showPicker();
                } else {
                  el?.click();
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
          尚无失效的密钥记录。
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
                        <span class="dk-key-desktop">{maskKey(dk.api_key)}</span>
                        <span class="dk-key-mobile">{maskKeyMobile(dk.api_key)}</span>
                        <CopyButton value={dk.api_key} title="复制 KEY" className="dk-copy-btn" />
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
                          {errMsg ? truncate(errMsg) : "-"}
                        </span>
                        {errMsg && (
                          <CopyButton value={errMsg} title="复制错误讯息" />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {isConfirmOpen && (
        <Dialog
          id="dkconfirm-overlay"
          isOpen={true}
          onClose={() => setIsConfirmOpen(false)}
          title="确认删除"
          footer={
            <>
              <button
                type="button"
                id="dkconfirm-ok-btn"
                class="btn btn-danger-solid"
                onClick={handleConfirmDelete}
              >
                确认删除
              </button>
              <button
                type="button"
                id="dkconfirm-cancel-btn"
                class="btn btn-ghost"
                onClick={() => setIsConfirmOpen(false)}
              >
                取消
              </button>
            </>
          }
        >
          <p id="dkconfirm-msg" class="dk-confirm-msg">
            确定删除以下 {selectedIds.size} 笔失效密钥？此操作无法复原。
          </p>
          <ul id="dkconfirm-list" class="dk-confirm-list">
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
