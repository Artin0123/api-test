import { useState, useEffect } from "preact/hooks";
import {
  maskKey,
  maskKeyMobile,
  formatDate,
  parseDateStr,
  truncate,
  extractHost,
  providerFormatLabel,
} from "../../shared/utils";
import { CustomSelect } from "./CustomSelect";
import { CopyButton } from "./CopyButton";
import { DateFilterInput } from "./DateFilterInput";
import { StepperPagination } from "./StepperPagination";
import type { DeadKeyRecord, ProviderConfig } from "../../shared/types";

export interface DeadKeysTabProps {
  deadKeys: DeadKeyRecord[];
  providers?: ProviderConfig[];
}

const DEAD_KEYS_PAGE_SIZE = 10;

export function DeadKeysTab({
  deadKeys,
  providers = [],
}: DeadKeysTabProps) {
  const [filterHost, setFilterHost] = useState("");
  const [filterCode, setFilterCode] = useState("");
  const [filterKey, setFilterKey] = useState("");
  const [filterTo, setFilterTo] = useState("");
  const [page, setPage] = useState(1);

  // 篩選條件一變就回到第一頁，避免停留在超出總頁數的頁碼。
  useEffect(() => {
    setPage(1);
  }, [filterHost, filterCode, filterKey, filterTo]);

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

  const totalPages = Math.max(1, Math.ceil(filtered.length / DEAD_KEYS_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const pagedDeadKeys = filtered.slice(
    (currentPage - 1) * DEAD_KEYS_PAGE_SIZE,
    currentPage * DEAD_KEYS_PAGE_SIZE,
  );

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

  const hostLabelMap = new Map<string, string>();
  for (const dk of deadKeys) {
    if (!dk.provider_host) continue;
    if (!hostLabelMap.has(dk.provider_host)) {
      const p = providers.find(
        (item: any) =>
          (item.alias && (dk.provider_host === item.alias || dk.provider_host.includes(item.alias))) ||
          (item.api_base && (extractHost(item.api_base) === dk.provider_host || dk.provider_host === extractHost(item.api_base))) ||
          (dk.fp && item.fp === dk.fp),
      );
      hostLabelMap.set(
        dk.provider_host,
        p ? providerFormatLabel(p, dk.provider_host) : dk.provider_host,
      );
    }
  }

  const hostOptions = [
    { value: "", label: "全部" },
    ...hosts.map((h) => ({ value: h, label: hostLabelMap.get(h) || h })),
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

        <DateFilterInput
          id="dk-f-to"
          value={filterTo}
          onChange={setFilterTo}
        />
      </div>

      {totalPages > 1 && (
        <div class="table-pager" id="dk-pagination-wrap">
          <StepperPagination
            id="dk-pagination"
            currentPage={currentPage}
            totalPages={totalPages}
            onGoPage={setPage}
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <div id="dk-empty" class="state-card">
          尚无失效的密钥记录。
        </div>
      ) : (
        <div id="dk-table-wrap" class="table-scroll">
          <table class="data-table dk-table">
            <thead>
              <tr>
                <th class="dk-num-col" scope="col">
                  编号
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
              {pagedDeadKeys.map((dk, idx) => {
                const errMsg = errorMessageOf(dk);
                return (
                  <tr key={dk.id}>
                    <td class="dk-num-col">
                      <span class="dk-num-cell">
                        {(currentPage - 1) * DEAD_KEYS_PAGE_SIZE + idx + 1}
                      </span>
                    </td>
                    <td class="dk-host-col">
                      <span class="dk-host-cell" title={dk.provider_host}>
                        {hostLabelMap.get(dk.provider_host) || dk.provider_host}
                      </span>
                    </td>
                    <td class="dk-key-col">
                      <div class="dk-key-line">
                        <code class="dk-key-cell" title={dk.api_key}>
                          <span class="dk-key-desktop">{maskKey(dk.api_key)}</span>
                          <span class="dk-key-mobile">{maskKeyMobile(dk.api_key)}</span>
                        </code>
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
                        {errMsg ? (
                          <>
                            <span class="dk-msg" title={errMsg}>
                              {truncate(errMsg)}
                            </span>
                            <CopyButton value={errMsg} title="复制错误讯息" />
                          </>
                        ) : (
                          <span class="na">(none)</span>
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
    </section>
  );
}
