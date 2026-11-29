import { useState, useEffect } from "preact/hooks";
import { maskKey } from "../../../shared/utils";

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
      <section class="tab-panel active">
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
    <section class="tab-panel active">
      <div class="panel-head">
        <div>
          <h2>轮询转发</h2>
          <p class="muted">密钥自动轮用，连续失败达门槛后禁用。</p>
        </div>
      </div>

      <div class="proxy-toolbar">
        <div class="proxy-toolbar-row proxy-toolbar-row--provider">
          <div class="proxy-provider-col">
            <label class="proxy-toolbar-label" for="proxy-provider-select">
              供应商
            </label>
            <select
              id="proxy-provider-select"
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
            <span class="font-mono">{`/proxy/${activeProvider.alias || ""}/`}</span>
          </div>
        </div>

        <div class="proxy-toolbar-row proxy-toolbar-row--model">
          <div class="proxy-model-group">
            <label class="proxy-toolbar-label" for="proxy-test-model">
              测试模型
            </label>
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
            <div class="proxy-summary">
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
              class="btn btn-secondary btn-sm"
              onClick={() => onRecoverKey(activeProvider.fp, undefined, true)}
            >
              全部恢复
            </button>
          </div>
        </div>
      </div>

      <div class="proxy-key-grid">
        {keys.map((k: any) => (
          <div
            key={k.id}
            class={`proxy-key-card ${k.disabled ? "proxy-key-card--disabled" : ""}`}
          >
            <div class="proxy-key-card-head">
              <span class="font-mono">{maskKey(k.key)}</span>
              <span
                class={`badge ${k.disabled ? "badge-danger" : "badge-success"}`}
              >
                {k.disabled ? "已禁用" : "正常"}
              </span>
            </div>
            <div class="proxy-key-card-body">
              <div>连续失败: {k.fail_count || 0}</div>
              <div>最后使用: {k.last_used_at || "从未"}</div>
            </div>
            <div class="proxy-key-card-btns">
              <button
                type="button"
                class="btn btn-xs btn-secondary"
                onClick={() => onTestKey(activeProvider.fp, k.id, currentModel)}
              >
                测试
              </button>
              {k.disabled ? (
                <button
                  type="button"
                  class="btn btn-xs btn-primary"
                  onClick={() => onRecoverKey(activeProvider.fp, k.id)}
                >
                  恢复
                </button>
              ) : (
                <button
                  type="button"
                  class="btn btn-xs btn-danger-solid"
                  onClick={() => onDisableKey(activeProvider.fp, k.id)}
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
