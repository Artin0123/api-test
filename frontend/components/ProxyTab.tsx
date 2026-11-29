import { useState, useEffect } from "preact/hooks";
import { maskKey, proxyTimeLabel } from "../../shared/utils";

export interface ProxyTabProps {
  providers: any[];
  onTestKey: (fp: string, id: number, model?: string) => Promise<any>;
  onDisableKey: (fp: string, id: number) => Promise<any>;
  onRecoverKey: (fp: string, id?: number, all?: boolean) => Promise<any>;
  onCommitTests: (fp: string, records: any[]) => Promise<any>;
}

export function ProxyTab({
  providers,
  onTestKey,
  onDisableKey,
  onRecoverKey,
  onCommitTests,
}: ProxyTabProps) {
  const [selectedFp, setSelectedFp] = useState<string>("");
  const [currentModel, setCurrentModel] = useState<string>("");

  const activeProvider =
    providers.find((p) => p.fp === selectedFp) || providers[0] || null;

  useEffect(() => {
    if (!selectedFp && providers.length > 0) {
      setSelectedFp(providers[0].fp);
      setCurrentModel(providers[0].test_model || providers[0].models?.[0] || "");
    }
  }, [providers, selectedFp]);

  if (!activeProvider) {
    return (
      <section class="tab-panel active" id="tab-proxy">
        <div class="panel-head">
          <div>
            <h2>轮询转发</h2>
            <p class="muted">密钥自动轮用，连续失败达门槛后禁用。</p>
          </div>
        </div>
        <p class="muted">尚无配置具有别名（alias）的服务商，请先至「来源管理」设定。</p>
      </section>
    );
  }

  const keys = activeProvider.keys || [];
  const availableCount = keys.filter((k: any) => !k.disabled).length;
  const disabledCount = keys.filter((k: any) => k.disabled).length;

  return (
    <section class="tab-panel active" id="tab-proxy">
      <div class="panel-head">
        <div>
          <h2>轮询转发</h2>
          <p class="muted">密钥自动轮用，连续失败达门槛后禁用。</p>
        </div>
      </div>

      <div class="proxy-toolbar">
        <div class="proxy-toolbar-row proxy-toolbar-row--provider">
          <div class="proxy-provider-col">
            <label class="proxy-toolbar-label" for="proxy-provider">
              供应商
            </label>
            <select
              id="proxy-provider"
              class="input-select"
              value={activeProvider.fp}
              onChange={(e) => {
                const fp = (e.target as HTMLSelectElement).value;
                setSelectedFp(fp);
                const p = providers.find((it) => it.fp === fp);
                if (p) setCurrentModel(p.test_model || p.models?.[0] || "");
              }}
            >
              {providers.map((p) => (
                <option key={p.fp} value={p.fp}>
                  {p.alias || p.provider_type}
                </option>
              ))}
            </select>
          </div>

          <div class="proxy-url-group">
            <span class="proxy-toolbar-label">转发地址</span>
            <div class="proxy-url-wrap">
              <span id="proxy-url" class="font-mono">{`/proxy/${activeProvider.alias || ""}/`}</span>
              <button
                id="proxy-url-copy"
                type="button"
                class="btn proxy-url-copy"
                title="复制转发地址"
                onClick={() => {
                  const url =
                    typeof window !== "undefined"
                      ? `${window.location.origin}/proxy/${activeProvider.alias || ""}/`
                      : `/proxy/${activeProvider.alias || ""}/`;
                  navigator.clipboard?.writeText(url);
                }}
              >
                📋
              </button>
            </div>
          </div>
        </div>

        <div class="proxy-toolbar-row proxy-toolbar-row--model">
          <div class="proxy-model-group">
            <span class="proxy-model-heading">
              <label class="proxy-toolbar-label" for="proxy-test-model">
                测试模型
              </label>
              <span class="info-icon" title="点击测试按钮后才储存测试模型">ℹ️</span>
            </span>
            <input
              id="proxy-test-model"
              type="text"
              class="input-text"
              value={currentModel}
              onInput={(e) => setCurrentModel((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="proxy-summary-group">
            <span class="proxy-toolbar-label">密钥状态</span>
            <div class="proxy-summary" id="proxy-summary">
              <span class="proxy-summary-cell proxy-summary-ok" title="有效数量">
                {availableCount}
              </span>
              <span class="proxy-summary-cell proxy-summary-fail" title="无效数量">
                {disabledCount}
              </span>
            </div>
          </div>

          <div class="proxy-action-group">
            <button
              type="button"
              id="proxy-test-disabled"
              class="btn btn-secondary btn-sm"
              onClick={async () => {
                const disabledKeys = keys.filter((k: any) => k.disabled);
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
              }}
            >
              测试无效密钥
            </button>
            <button
              type="button"
              id="proxy-recover-all"
              class="btn btn-secondary btn-sm"
              onClick={() => {
                if (confirm("确认恢复此服务商下所有已禁用的密钥？")) {
                  onRecoverKey(activeProvider.fp, undefined, true);
                }
              }}
            >
              全部恢复
            </button>
          </div>
        </div>
      </div>

      <div class="proxy-key-grid" id="proxy-key-grid">
        {keys.map((k: any) => (
          <div
            key={k.id}
            class={`proxy-key-card ${k.disabled ? "proxy-key-card--disabled" : ""}`}
          >
            <div class="proxy-key-card-head">
              <span class="font-mono">{k.masked || maskKey(k.key)}</span>
              <span
                class={`badge ${k.disabled ? "badge-danger" : "badge-success"}`}
              >
                {k.disabled ? "已禁用" : "正常"}
              </span>
            </div>
            <div class="proxy-key-card-body">
              <div>连续失败: {k.fail_count || 0}</div>
              <div>最后使用: {proxyTimeLabel(k.last_used_at)}</div>
            </div>
            <div class="proxy-key-card-btns">
              <button
                type="button"
                class="btn btn-xs btn-secondary"
                data-proxy-test={k.id}
                onClick={() => onTestKey(activeProvider.fp, k.id, currentModel)}
              >
                测试
              </button>
              {k.disabled ? (
                <button
                  type="button"
                  class="btn btn-xs btn-primary"
                  data-proxy-recover={k.id}
                  onClick={() => onRecoverKey(activeProvider.fp, k.id)}
                >
                  恢复
                </button>
              ) : (
                <button
                  type="button"
                  class="btn btn-xs btn-danger-solid"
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
        ))}
      </div>
    </section>
  );
}
