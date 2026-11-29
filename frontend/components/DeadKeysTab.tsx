import { useState } from "preact/hooks";
import { maskKey } from "../../shared/utils";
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
  const [filterHost, setFilterHost] = useState("");
  const [filterCode, setFilterCode] = useState("");
  const [filterKey, setFilterKey] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());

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

  const handleBulk = () => {
    if (!selectedIds.size) return;
    if (confirm(`确认删除选取的 ${selectedIds.size} 笔失效密钥？`)) {
      onBulkDelete(Array.from(selectedIds));
      setSelectedIds(new Set());
    }
  };

  return (
    <section class="tab-panel active">
      <div class="panel-head">
        <div>
          <h2>失效密钥</h2>
          <p class="muted">自动归档各供应商检测失败之密钥，可单笔或批量移除。</p>
        </div>
        {selectedIds.size > 0 && (
          <button
            type="button"
            class="btn btn-danger-solid"
            onClick={handleBulk}
          >
            批量删除 ({selectedIds.size})
          </button>
        )}
      </div>

      <div class="filter-panel" id="dk-filter-panel">
        <div class="filter-row">
          <input
            type="text"
            class="input-text"
            placeholder="筛选供应商"
            value={filterHost}
            onInput={(e) => setFilterHost((e.target as HTMLInputElement).value)}
          />
          <input
            type="text"
            class="input-text"
            placeholder="筛选状态码"
            value={filterCode}
            onInput={(e) => setFilterCode((e.target as HTMLInputElement).value)}
          />
          <input
            type="text"
            class="input-text"
            placeholder="Key 搜寻"
            value={filterKey}
            onInput={(e) => setFilterKey((e.target as HTMLInputElement).value)}
          />
        </div>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col" class="col-select">
                选
              </th>
              <th scope="col">供应商</th>
              <th scope="col">状态码</th>
              <th scope="col">密钥</th>
              <th scope="col">最后错误讯息</th>
              <th scope="col">纪录时间</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} class="text-center muted">
                  无相符失效密钥。
                </td>
              </tr>
            ) : (
              filtered.map((dk) => (
                <tr key={dk.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(dk.id)}
                      onChange={() => toggleSelect(dk.id)}
                    />
                  </td>
                  <td>{dk.provider_host}</td>
                  <td>
                    <span class="badge badge-danger">{dk.error_code || "-"}</span>
                  </td>
                  <td class="font-mono">{maskKey(dk.api_key)}</td>
                  <td class="text-truncate">
                    {dk.error_detail?.message || JSON.stringify(dk.error_detail) || "-"}
                  </td>
                  <td>
                    {dk.expired_at || dk.created_at
                      ? new Date(dk.expired_at || dk.created_at!).toLocaleString()
                      : "-"}
                  </td>
                  <td>
                    <button
                      type="button"
                      class="btn btn-xs btn-ghost"
                      onClick={() => onDelete(dk.id)}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
