import { useState, useEffect } from "preact/hooks";
import {
  maskKey,
  splitModels,
  proxyTimeLabel,
  proxyTimeTitle,
  copyText,
} from "../../shared/utils";
import { CustomSelect } from "./CustomSelect";
import { Tooltip } from "./Tooltip";
import { COPY_SVG, PAGE_PREV_SVG, PAGE_NEXT_SVG } from "./Icons";
import type { ProxyProviderState } from "../../shared/types";

export interface ProxyTabProps {
  providers: ProxyProviderState[];
  proxyEnabled?: boolean;
  onRefresh?: () => void;
  onTestKey: (fp: string, id: number, model: string) => Promise<any>;
  onDisableKey?: (fp: string, id: number) => Promise<any>;
  onRecoverKey?: (fp: string, id?: number, all?: boolean) => Promise<any>;
  onCommitTests?: (fp: string, records: any) => Promise<any>;
  onBatchTest?: (
    fp: string,
    mode: "active" | "disabled",
    model: string,
  ) => Promise<any>;
  onRecoverAll?: (fp: string) => Promise<any>;
  onToggleKey?: (fp: string, id: number, disable: boolean) => Promise<any>;
}

const PROXY_PAGE_SIZE = 9;

export function ProxyTab({
  providers,
  proxyEnabled = true,
  onRefresh,
  onTestKey,
  onDisableKey,
  onRecoverKey,
  onCommitTests,
  onBatchTest,
  onRecoverAll,
  onToggleKey,
}: ProxyTabProps) {
  const validProviders = providers.filter((p) => p && p.alias);
  const [selectedFp, setSelectedFp] = useState<string>(
    validProviders[0]?.fp || "",
  );
  const [currentModel, setCurrentModel] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (
      (!selectedFp || !validProviders.some((p) => p.fp === selectedFp)) &&
      validProviders.length > 0
    ) {
      setSelectedFp(validProviders[0].fp);
    }
  }, [validProviders, selectedFp]);

  const activeProvider =
    validProviders.find((p) => p.fp === selectedFp) || validProviders[0];

  const models: string[] = activeProvider
    ? Array.isArray(activeProvider.models)
      ? activeProvider.models
      : typeof activeProvider.models === "string"
        ? splitModels(activeProvider.models)
        : []
    : [];

  useEffect(() => {
    if (activeProvider) {
      const defaultM = activeProvider.test_model || models[0] || "";
      setCurrentModel(defaultM);
      setPage(1);
      setPageInput("1");
    }
  }, [activeProvider?.fp]);

  if (validProviders.length === 0) {
    return (
      <section class="tab-panel active" id="tab-proxy">
        <div class="panel-head">
          <div>
            <h2>轮询转发</h2>
            <p class="muted">密钥自动轮用，连续失败达门槛后禁用。</p>
          </div>
        </div>
        {!proxyEnabled && (
          <div id="proxy-notice" class="alert alert-error">
            转发功能目前停用
          </div>
        )}
        <div id="proxy-empty" class="state-card">
          尚未添加已设定转发别名的服务商，请先到「来源管理」配置转发别名。
        </div>
      </section>
    );
  }

  const rawKeys = activeProvider?.keys || [];
  const activeKeys = rawKeys.filter((k) => !k.disabled);
  const disabledKeys = rawKeys.filter((k) => k.disabled);
  const sortedKeys = [...activeKeys, ...disabledKeys];

  const availableCount = activeKeys.length;
  const disabledCount = disabledKeys.length;

  const totalPages = Math.max(1, Math.ceil(sortedKeys.length / PROXY_PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), totalPages);

  const pageKeys = sortedKeys.slice(
    (currentPage - 1) * PROXY_PAGE_SIZE,
    currentPage * PROXY_PAGE_SIZE,
  );

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const fullUrl = `${origin}/proxy/${activeProvider?.alias || ""}`;

  const goToPage = (p: number) => {
    const target = Math.max(1, Math.min(p, totalPages));
    setPage(target);
    setPageInput(String(target));
  };

  const commitPageInput = () => {
    const num = parseInt(pageInput, 10);
    if (Number.isFinite(num)) {
      goToPage(num);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handleCopy = (text: string) => {
    copyText(text);
  };

  const handleTestKey = async (id: number) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      await onTestKey(activeProvider.fp, id, currentModel);
      onRefresh?.();
    } finally {
      setIsBusy(false);
    }
  };

  const handleBatch = async (mode: "active" | "disabled") => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      if (onBatchTest) {
        await onBatchTest(activeProvider.fp, mode, currentModel);
      }
      onRefresh?.();
    } finally {
      setIsBusy(false);
    }
  };

  const handleRecover = async () => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      if (onRecoverKey) {
        await onRecoverKey(activeProvider.fp, undefined, true);
      } else if (onRecoverAll) {
        await onRecoverAll(activeProvider.fp);
      }
      onRefresh?.();
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggle = async (id: number, disable: boolean) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      if (onToggleKey) {
        await onToggleKey(activeProvider.fp, id, disable);
      } else if (disable && onDisableKey) {
        await onDisableKey(activeProvider.fp, id);
      } else if (!disable && onRecoverKey) {
        await onRecoverKey(activeProvider.fp, id, false);
      }
      onRefresh?.();
    } finally {
      setIsBusy(false);
    }
  };

  const providerOptions = validProviders.map((p) => ({
    value: p.fp,
    label: p.alias || p.provider_type,
  }));

  const modelOptions = models.map((m) => ({
    value: String(m),
    label: String(m),
  }));

  return (
    <section class="tab-panel active" id="tab-proxy">
      <div class="panel-head">
        <div>
          <h2>轮询转发</h2>
          <p class="muted">密钥自动轮用，连续失败达门槛后禁用。</p>
        </div>
      </div>

      {!proxyEnabled && (
        <div id="proxy-notice" class="alert alert-error">
          转发功能目前停用
        </div>
      )}

      <div class="proxy-toolbar" id="proxy-toolbar">
        <div class="proxy-toolbar-row proxy-toolbar-row--provider">
          <div class="proxy-provider-group">
            <label class="proxy-toolbar-label" for="proxy-provider">
              供应商
            </label>
            <div class="proxy-provider-col">
              <CustomSelect
                id="proxy-provider"
                value={activeProvider.fp}
                options={providerOptions}
                onChange={(fp) => {
                  setSelectedFp(fp);
                  const p = validProviders.find((it) => it.fp === fp);
                  if (p) {
                    const m = Array.isArray(p.models)
                      ? p.models
                      : splitModels(p.models || "");
                    setCurrentModel(p.test_model || m[0] || "");
                  }
                  setPage(1);
                  setPageInput("1");
                }}
              />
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
                onClick={() => handleCopy(fullUrl)}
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
              <Tooltip content="点击测试按钮后才储存测试模型" />
            </span>
            <CustomSelect
              id="proxy-test-model"
              className="proxy-model-select"
              value={currentModel}
              options={modelOptions}
              onChange={(m) => setCurrentModel(m)}
            />
          </div>

          <div id="proxy-summary" class="proxy-summary">
            <span class="proxy-summary-label">密钥状态</span>
            <span class="proxy-summary-group">
              <span
                class="proxy-summary-cell proxy-summary-ok proxy-summary-num"
                title="有效数量"
              >
                {availableCount}
              </span>
              <span
                class="proxy-summary-cell proxy-summary-fail proxy-summary-num"
                title="无效数量"
              >
                {disabledCount}
              </span>
            </span>
          </div>

          <div class="proxy-action-group">
            <button
              id="proxy-test-active"
              class="btn btn-secondary btn-sm"
              type="button"
              disabled={isBusy || availableCount === 0}
              onClick={() => handleBatch("active")}
            >
              测试有效密钥
            </button>
            <button
              id="proxy-test-disabled"
              class="btn btn-secondary btn-sm"
              type="button"
              disabled={isBusy || disabledCount === 0}
              onClick={() => handleBatch("disabled")}
            >
              测试无效密钥
            </button>
            <button
              id="proxy-recover-all"
              class="btn btn-secondary btn-sm"
              type="button"
              disabled={isBusy || disabledCount === 0}
              onClick={handleRecover}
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
              const timeTitle = proxyTimeTitle(k.last_used_at);
              const relativeTime = proxyTimeLabel(k.last_used_at);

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
                        onClick={() => handleCopy(k.key)}
                      >
                        {COPY_SVG}
                      </button>
                    )}
                  </div>

                  <div class="proxy-key-card-meta">
                    <span>
                      失败{" "}
                      <strong data-proxy-fail-count>
                        {Number(k.fail_count || 0)}
                      </strong>
                    </span>
                    <span
                      data-last-used={k.last_used_at}
                      title={timeTitle || undefined}
                    >
                      最近使用 {relativeTime}
                    </span>
                  </div>

                  <div class="proxy-key-card-actions">
                    {k.disabled && (
                      <span class="proxy-key-state-tag">已失效</span>
                    )}
                    <div class="proxy-key-card-btns">
                      <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        data-proxy-test={k.id}
                        disabled={isBusy}
                        onClick={() => handleTestKey(k.id)}
                      >
                        测试
                      </button>
                      <button
                        type="button"
                        class={`btn ${k.disabled ? "btn-secondary" : "btn-danger"} btn-sm`}
                        data-proxy-disable={k.id}
                        disabled={isBusy}
                        onClick={() => handleToggle(k.id, !k.disabled)}
                      >
                        {k.disabled ? "恢复" : "禁用"}
                      </button>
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
