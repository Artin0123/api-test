import { useState, useEffect, useRef } from "preact/hooks";
import {
  maskKey,
  splitModels,
  proxyTimeLabel,
  proxyTimeTitle,
  formatProxyTestDuration,
  formatProxyTestError,
} from "../../shared/utils";
import {
  showProxyToast,
  dismissProxyToast,
  PROXY_TOAST_OK_MS,
  PROXY_TOAST_FAIL_MS,
  PROXY_TOAST_FADE_MS,
} from "../toast";
import { CustomSelect } from "./CustomSelect";
import { Tooltip } from "./Tooltip";
import { CopyButton } from "./CopyButton";
import { StepperPagination } from "./StepperPagination";
import type { ProxyProviderState } from "../../shared/types";

export interface ProxyTabProps {
  providers: ProxyProviderState[];
  proxyEnabled?: boolean;
  onRefresh?: () => void;
  onTestKey: (
    fp: string,
    id: number,
    model: string,
    fromBatch?: boolean,
  ) => Promise<any>;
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
  onToast?: (
    msg: string,
    options?:
      | { type?: "ok" | "fail" | "info"; duration?: number; pending?: boolean }
      | "ok"
      | "fail"
      | "info",
  ) => any;
  onDismissToast?: (toast: any) => void;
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
  onToast,
  onDismissToast,
}: ProxyTabProps) {
  const validProviders = providers.filter((p) => p && p.alias);
  const [selectedFp, setSelectedFp] = useState<string>(
    validProviders[0]?.fp || "",
  );
  const [currentModel, setCurrentModel] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState("1");
  const [isBusy, setIsBusy] = useState(false);

  const sectionRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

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
      <section class="tab-panel active" id="tab-proxy" ref={sectionRef}>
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

  // Stable card order: only re-sorted when switching provider or mounting
  const [cardOrder, setCardOrder] = useState<{
    fp: string;
    ids: (number | string)[];
  }>(() => {
    if (!activeProvider) return { fp: "", ids: [] };
    const sorted = [...(activeProvider.keys || [])].sort((a, b) => {
      const da = a.disabled ? 1 : 0;
      const db = b.disabled ? 1 : 0;
      return da - db;
    });
    return {
      fp: activeProvider.fp,
      ids: sorted.map((k) => k.id ?? k.masked),
    };
  });

  let currentOrder = cardOrder;
  if (activeProvider && cardOrder.fp !== activeProvider.fp) {
    const sorted = [...(activeProvider.keys || [])].sort((a, b) => {
      const da = a.disabled ? 1 : 0;
      const db = b.disabled ? 1 : 0;
      return da - db;
    });
    currentOrder = {
      fp: activeProvider.fp,
      ids: sorted.map((k) => k.id ?? k.masked),
    };
    setCardOrder(currentOrder);
  }

  const rawKeys = activeProvider?.keys || [];
  const keyMap = new Map(rawKeys.map((k) => [k.id ?? k.masked, k]));

  // Display cards according to currentOrder; failed/recovered keys stay in-place
  const sortedKeys: typeof rawKeys = [];
  const visited = new Set<number | string>();
  for (const id of currentOrder.ids) {
    const k = keyMap.get(id);
    if (k) {
      sortedKeys.push(k);
      visited.add(id);
    }
  }
  for (const k of rawKeys) {
    const id = k.id ?? k.masked;
    if (!visited.has(id)) {
      sortedKeys.push(k);
    }
  }

  const availableCount = rawKeys.filter((k) => !k.disabled).length;
  const disabledCount = rawKeys.filter((k) => k.disabled).length;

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

  const triggerToast = (
    msg: string,
    options?:
      | { type?: "ok" | "fail" | "info"; duration?: number; pending?: boolean }
      | "ok"
      | "fail"
      | "info",
  ) => {
    if (onToast) return onToast(msg, options);
    return showProxyToast(msg, options);
  };

  const triggerDismiss = (toast: any) => {
    if (onDismissToast) {
      onDismissToast(toast);
    } else {
      dismissProxyToast(toast);
    }
  };

  const handleTestKey = async (id: number) => {
    if (isBusy) return;
    const p = activeProvider;
    if (!p) return;
    const selectedModel = currentModel.trim();
    if (!selectedModel) {
      triggerToast("尚未设定测试模型。", {
        type: "fail",
        duration: PROXY_TOAST_FAIL_MS,
      });
      return;
    }
    setIsBusy(true);
    const pendingToast = triggerToast("正在测试密钥", {
      type: "info",
      duration: 0,
      pending: true,
    });
    try {
      const res = await onTestKey(p.fp, id, selectedModel, false);
      const ms = res?.ms ?? res?.latency_ms ?? 0;
      if (res && res.ok) {
        triggerToast(`测试成功 ${formatProxyTestDuration(ms)}`, {
          type: "ok",
          duration: PROXY_TOAST_OK_MS,
        });
      } else {
        triggerToast(`测试失败 ${formatProxyTestError(res)}`, {
          type: "fail",
          duration: PROXY_TOAST_FAIL_MS,
        });
      }
      onRefresh?.();
      return res;
    } catch (err: any) {
      triggerToast(`测试失败 ${err.message || "请求失败"}`, {
        type: "fail",
        duration: PROXY_TOAST_FAIL_MS,
      });
    } finally {
      if (pendingToast) {
        setTimeout(
          () => triggerDismiss(pendingToast),
          PROXY_TOAST_FADE_MS,
        );
      }
      setIsBusy(false);
    }
  };

  const handleBatch = async (mode: "active" | "disabled") => {
    if (isBusy) return;
    const p = activeProvider;
    if (!p) return;
    const selectedModel = currentModel.trim();
    if (!selectedModel) {
      triggerToast("尚未设定测试模型。", {
        type: "fail",
        duration: PROXY_TOAST_FAIL_MS,
      });
      return;
    }
    const targetKeys = (p.keys || []).filter((k) => {
      if (k.id == null) return false;
      return mode === "disabled" ? k.disabled : !k.disabled;
    });
    if (!targetKeys.length) {
      triggerToast("没有符合这个条件的密钥。", {
        type: "info",
        duration: PROXY_TOAST_OK_MS,
      });
      return;
    }

    setIsBusy(true);
    const pendingToast = triggerToast(
      mode === "disabled" ? "正在测试无效密钥" : "正在测试有效密钥",
      { type: "info", duration: 0, pending: true },
    );

    let ok = 0;
    let fail = 0;
    const commitResults: { id: number; ok: boolean }[] = [];

    try {
      if (onBatchTest) {
        await onBatchTest(p.fp, mode, selectedModel);
      } else {
        for (const k of targetKeys) {
          try {
            const res = await onTestKey(p.fp, k.id!, selectedModel, true);
            if (res && res.ok) {
              ok++;
              commitResults.push({ id: Number(k.id), ok: true });
            } else {
              fail++;
              commitResults.push({ id: Number(k.id), ok: false });
            }
          } catch {
            fail++;
            commitResults.push({ id: Number(k.id), ok: false });
          }
        }
        if (onCommitTests && commitResults.length > 0) {
          await onCommitTests(p.fp, commitResults);
        }
      }
      onRefresh?.();
      triggerToast(
        `测试完成，${ok} 个成功，${fail} 个失败。`,
        {
          type: fail > 0 ? "fail" : "ok",
          duration: fail > 0 ? PROXY_TOAST_FAIL_MS : PROXY_TOAST_OK_MS,
        },
      );
    } catch (err: any) {
      triggerToast(`批量测试失败：${err.message || ""}`, {
        type: "fail",
        duration: PROXY_TOAST_FAIL_MS,
      });
    } finally {
      if (pendingToast) {
        setTimeout(
          () => triggerDismiss(pendingToast),
          PROXY_TOAST_FADE_MS,
        );
      }
      setIsBusy(false);
    }
  };

  const handleRecover = async () => {
    if (isBusy) return;
    const disabledCount = (activeProvider?.keys || []).filter((k) => k.disabled).length;
    if (disabledCount === 0) return;
    if (
      !confirm(
        `确定恢复当前供应商下的全部 ${disabledCount} 把失效密钥？恢复后会重新参与轮用。`,
      )
    ) {
      return;
    }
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
    if (disable && !confirm("确定禁用这把密钥？禁用后将不再参与轮用。")) {
      return;
    }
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
    <section class="tab-panel active" id="tab-proxy" ref={sectionRef}>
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
              <CopyButton
                id="proxy-url-copy"
                value={fullUrl}
                title="复制转发网址"
                variant="input"
              />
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
        </div>
      </div>

      {rawKeys.length === 0 ? (
        <div id="proxy-key-empty" class="state-card">
          这个服务商没有密钥，请到「来源管理」补上。
        </div>
      ) : (
        <>
          <div class="proxy-actions-bar" id="proxy-actions-bar">
            {sortedKeys.length >= 10 ? (
              <StepperPagination
                id="proxy-pagination"
                currentPage={currentPage}
                totalPages={totalPages}
                onGoPage={goToPage}
              />
            ) : (
              <div class="proxy-pagination-placeholder" aria-hidden="true" />
            )}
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

          <div class="proxy-key-grid" id="proxy-key-grid" ref={gridRef}>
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
                    {k.key ? (
                      <CopyButton value={k.key} title="复制 KEY" />
                    ) : (
                      <CopyButton value={mask} title="复制 KEY" />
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
        </>
      )}
    </section>
  );
}
