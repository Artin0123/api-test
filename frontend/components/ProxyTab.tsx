import { useState, useEffect } from "preact/hooks";
import { maskKey, proxyTimeLabel, splitModels } from "../../shared/utils";

export interface ProxyTabProps {
  providers: any[];
  onTestKey: (fp: string, id: number, model?: string) => Promise<any>;
  onDisableKey: (fp: string, id: number) => Promise<any>;
  onRecoverKey: (fp: string, id?: number, all?: boolean) => Promise<any>;
  onCommitTests: (fp: string, records: any[]) => Promise<any>;
}

const PROXY_PAGE_SIZE = 9;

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

export function ProxyTab({
  providers,
  onTestKey,
  onDisableKey,
  onRecoverKey,
  onCommitTests,
}: ProxyTabProps) {
  const [selectedFp, setSelectedFp] = useState<string>("");
  const [currentModel, setCurrentModel] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>("1");

  const validProviders = providers.filter(
    (p) => p && String(p.alias || "").trim(),
  );

  const activeProvider =
    validProviders.find((p) => p.fp === selectedFp) ||
    validProviders[0] ||
    null;

  useEffect(() => {
    if (!selectedFp && validProviders.length > 0) {
      setSelectedFp(validProviders[0].fp);
      const mList = Array.isArray(validProviders[0].models)
        ? validProviders[0].models
        : splitModels(validProviders[0].models);
      setCurrentModel(validProviders[0].test_model || mList[0] || "");
      setPage(1);
      setPageInput("1");
    }
  }, [validProviders, selectedFp]);

  if (!activeProvider) {
    return (
      <section class="tab-panel active" id="tab-proxy">
        <div class="panel-head">
          <div>
            <h2>轮询转发</h2>
            <p class="muted">密钥自动轮用，连续失败达门槛后禁用。</p>
          </div>
        </div>
        <div class="state-card" id="proxy-empty">
          尚未添加已设定转发别名的服务商，请先到「来源管理」配置转发别名。
        </div>
      </section>
    );
  }

  const modelsList = Array.isArray(activeProvider.models)
    ? activeProvider.models
    : splitModels(activeProvider.models);
  const models = [
    ...new Set(modelsList.map((m: any) => String(m).trim()).filter(Boolean)),
  ];
  if (currentModel && !models.includes(currentModel)) {
    models.unshift(currentModel);
  }

  const rawKeys: any[] = activeProvider.keys || [];
  // Sort: active keys first, disabled keys last
  const sortedKeys = [...rawKeys].sort((a, b) => {
    const da = a.disabled ? 1 : 0;
    const db = b.disabled ? 1 : 0;
    return da - db || (a.id ?? 0) - (b.id ?? 0);
  });

  const availableCount = rawKeys.filter((k: any) => !k.disabled).length;
  const disabledCount = rawKeys.filter((k: any) => k.disabled).length;

  const totalPages = Math.max(1, Math.ceil(sortedKeys.length / PROXY_PAGE_SIZE));
  const currentPage = Math.min(totalPages, Math.max(1, page));
  const pageKeys = sortedKeys.slice(
    (currentPage - 1) * PROXY_PAGE_SIZE,
    currentPage * PROXY_PAGE_SIZE,
  );

  const fullUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/proxy/${activeProvider.alias || ""}`
      : `/proxy/${activeProvider.alias || ""}`;

  const handleCopyUrl = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(fullUrl);
    }
  };

  const handleTestActive = async () => {
    const activeKeys = rawKeys.filter((k: any) => !k.disabled);
    const records: any[] = [];
    for (const k of activeKeys) {
      const res = await onTestKey(activeProvider.fp, k.id, currentModel);
      records.push({
        id: k.id,
        ok: !!res?.ok,
        error: res?.error || null,
        latency_ms: res?.latency_ms || null,
        model: currentModel,
      });
    }
    if (records.length && onCommitTests) {
      await onCommitTests(activeProvider.fp, records);
    }
  };

  const handleTestDisabled = async () => {
    const disabledKeys = rawKeys.filter((k: any) => k.disabled);
    const records: any[] = [];
    for (const k of disabledKeys) {
      const res = await onTestKey(activeProvider.fp, k.id, currentModel);
      records.push({
        id: k.id,
        ok: !!res?.ok,
        error: res?.error || null,
        latency_ms: res?.latency_ms || null,
        model: currentModel,
      });
    }
    if (records.length && onCommitTests) {
      await onCommitTests(activeProvider.fp, records);
    }
  };

  const handleRecoverAll = () => {
    if (confirm("确认恢复此服务商下所有已禁用的密钥？")) {
      onRecoverKey(activeProvider.fp, undefined, true);
    }
  };

  const goToPage = (p: number) => {
    const next = Math.min(totalPages, Math.max(1, p));
    setPage(next);
    setPageInput(String(next));
  };

  const commitPageInput = () => {
    const num = parseInt(pageInput, 10);
    if (Number.isFinite(num)) {
      goToPage(num);
    } else {
      setPageInput(String(currentPage));
    }
  };

  return (
    <section class="tab-panel active" id="tab-proxy">
      <div class="panel-head">
        <div>
          <h2>轮询转发</h2>
          <p class="muted">密钥自动轮用，连续失败达门槛后禁用。</p>
        </div>
      </div>

      <div class="proxy-toolbar" id="proxy-toolbar">
        <div class="proxy-toolbar-row proxy-toolbar-row--provider">
          <div class="proxy-provider-group">
            <label class="proxy-toolbar-label" for="proxy-provider">
              供应商
            </label>
            <div class="proxy-provider-col">
              <select
                id="proxy-provider"
                class="input-select"
                value={activeProvider.fp}
                onChange={(e) => {
                  const fp = (e.target as HTMLSelectElement).value;
                  setSelectedFp(fp);
                  const p = validProviders.find((it) => it.fp === fp);
                  if (p) {
                    const m = Array.isArray(p.models)
                      ? p.models
                      : splitModels(p.models);
                    setCurrentModel(p.test_model || m[0] || "");
                  }
                  setPage(1);
                  setPageInput("1");
                }}
              >
                {validProviders.map((p) => (
                  <option key={p.fp} value={p.fp}>
                    {p.alias || p.provider_type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div class="proxy-url-group">
            <span class="proxy-toolbar-label">转发地址</span>
            <div class="proxy-url-wrap">
              <code id="proxy-url" class="input-text proxy-url">
                {fullUrl}
              </code>
              <button
                id="proxy-url-copy"
                type="button"
                class="btn btn-ghost btn-icon copy-btn proxy-url-copy"
                title="复制转发网址"
                aria-label="复制转发网址"
                onClick={handleCopyUrl}
              >
                {COPY_SVG}
              </button>
            </div>
          </div>
        </div>

        <div class="proxy-toolbar-row proxy-toolbar-row--model">
          <div class="proxy-model-group">
            <span class="proxy-model-heading">
              <label class="proxy-model-label" for="proxy-test-model">
                测试模型
              </label>
              <span class="info-icon" tabIndex={0}>
                <svg
                  viewBox="0 0 24 24"
                  width="14"
                  height="14"
                  stroke="currentColor"
                  stroke-width="2"
                  fill="none"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
                <span class="info-tooltip">点击测试按钮后才储存测试模型</span>
              </span>
            </span>
            <select
              id="proxy-test-model"
              class="input-select proxy-model-select"
              value={currentModel}
              onChange={(e) =>
                setCurrentModel((e.target as HTMLSelectElement).value)
              }
            >
              {models.map((m: any) => (
                <option key={String(m)} value={String(m)}>
                  {String(m)}
                </option>
              ))}
            </select>
          </div>

          <div class="proxy-summary-group">
            <span class="proxy-summary-label">密钥状态</span>
            <div class="proxy-summary" id="proxy-summary">
              <span class="proxy-summary-cell proxy-summary-ok" title="有效数量">
                <span class="proxy-summary-num">{availableCount}</span>
              </span>
              <span
                class="proxy-summary-cell proxy-summary-fail"
                title="无效数量"
              >
                <span class="proxy-summary-num">{disabledCount}</span>
              </span>
            </div>
          </div>

          <div class="proxy-action-group">
            <button
              type="button"
              id="proxy-test-active"
              class="btn btn-secondary btn-sm"
              onClick={handleTestActive}
            >
              测试有效密钥
            </button>
            <button
              type="button"
              id="proxy-test-disabled"
              class="btn btn-secondary btn-sm"
              onClick={handleTestDisabled}
            >
              测试无效密钥
            </button>
            <button
              type="button"
              id="proxy-recover-all"
              class="btn btn-secondary btn-sm"
              onClick={handleRecoverAll}
            >
              恢复所有密钥
            </button>
          </div>
        </div>
      </div>

      {rawKeys.length === 0 ? (
        <div id="proxy-key-empty" class="state-card">
          这个服务商没有密钥，请到「来源管理」补上。
        </div>
      ) : (
        <>
          <div class="proxy-key-grid" id="proxy-key-grid">
            {pageKeys.map((k: any) => {
              const mask = k.masked || (k.key ? maskKey(k.key) : "");
              return (
                <article
                  key={k.id}
                  class={`proxy-key-card${k.disabled ? " proxy-key-card--disabled" : ""}`}
                  data-key-id={k.id}
                >
                  <div class="proxy-key-card-head">
                    <code class="proxy-key-mask" title={mask}>
                      {mask}
                    </code>
                    {k.key && (
                      <button
                        type="button"
                        class="btn btn-ghost btn-xs btn-icon copy-btn"
                        title="复制 KEY"
                        aria-label="复制 KEY"
                        onClick={() => {
                          if (typeof navigator !== "undefined") {
                            navigator.clipboard?.writeText(k.key);
                          }
                        }}
                      >
                        {COPY_SVG}
                      </button>
                    )}
                  </div>

                  <div class="proxy-key-card-meta">
                    <span>
                      失败 <strong data-proxy-fail-count>{k.fail_count || 0}</strong>
                    </span>
                    <span data-last-used={k.last_used_at}>
                      最近使用 {proxyTimeLabel(k.last_used_at)}
                    </span>
                  </div>

                  <div class="proxy-key-card-actions">
                    {k.disabled && <span class="proxy-key-state-tag">已失效</span>}
                    <div class="proxy-key-card-btns">
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        data-proxy-test={k.id}
                        onClick={() =>
                          onTestKey(activeProvider.fp, k.id, currentModel)
                        }
                      >
                        测试
                      </button>
                      {k.disabled ? (
                        <button
                          type="button"
                          class="btn btn-secondary btn-sm"
                          data-proxy-recover={k.id}
                          onClick={() => onRecoverKey(activeProvider.fp, k.id)}
                        >
                          恢复
                        </button>
                      ) : (
                        <button
                          type="button"
                          class="btn btn-danger btn-sm"
                          data-proxy-disable={k.id}
                          onClick={() => {
                            if (confirm("确认手动禁用此密钥？")) {
                              onDisableKey(activeProvider.fp, k.id);
                            }
                          }}
                        >
                          禁用
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div id="proxy-pagination" class="proxy-pagination">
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
          )}
        </>
      )}
    </section>
  );
}
