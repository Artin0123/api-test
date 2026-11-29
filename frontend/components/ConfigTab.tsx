import { maskKey, splitKeyLines, splitModels } from "../../shared/utils";
import type { ProviderConfig } from "../../shared/types";

export interface ConfigTabProps {
  providers: ProviderConfig[];
  onAdd: () => void;
  onEdit: (index: number) => void;
  onDelete: (index: number) => void;
  onToggleDisabled: (index: number) => void;
}

export function ConfigTab({
  providers,
  onAdd,
  onEdit,
  onDelete,
  onToggleDisabled,
}: ConfigTabProps) {
  return (
    <section class="tab-panel active" id="tab-config">
      <div class="panel-head">
        <div>
          <h2>来源管理</h2>
          <p class="muted">配置并维护各上游服务商、密钥与模型清单。</p>
        </div>
        <button type="button" class="btn btn-primary" onClick={onAdd}>
          新增来源
        </button>
      </div>

      <div class="provider-grid">
        {providers.length === 0 ? (
          <p class="muted">尚无配置，请点击上方「新增来源」。</p>
        ) : (
          providers.map((p, idx) => {
            const keys = splitKeyLines(p.keys);
            const models = splitModels(p.models);
            const isEnabled = p.enabled !== false;

            return (
              <div
                key={idx}
                class={`provider-card ${isEnabled ? "" : "provider-card--disabled"}`}
                data-card={idx}
              >
                <div class="provider-card-head">
                  <div class="provider-card-title">
                    <span class="badge">{p.provider_type}</span>
                    <span class="provider-card-alias">{p.alias || p.name || "(无别名)"}</span>
                    {!isEnabled && <span class="provider-card-state-tag">已停用</span>}
                  </div>
                  <div class="provider-card-actions">
                    <button
                      type="button"
                      class="btn btn-sm btn-secondary"
                      onClick={() => onToggleDisabled(idx)}
                    >
                      {isEnabled ? "停用" : "启用"}
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-secondary"
                      onClick={() => onEdit(idx)}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-danger-solid"
                      onClick={() => onDelete(idx)}
                    >
                      删除
                    </button>
                  </div>
                </div>

                <div class="provider-card-body">
                  <div class="meta-row">
                    <span class="meta-label">API Base:</span>
                    <span class="meta-val font-mono">{p.api_base}</span>
                  </div>
                  <div class="meta-row">
                    <span class="meta-label">密钥数量:</span>
                    <span class="meta-val">{keys.length} 支</span>
                  </div>
                  <div class="meta-row">
                    <span class="meta-label">模型数量:</span>
                    <span class="meta-val">{models.length} 个</span>
                  </div>
                  {keys.length > 0 && (
                    <div class="meta-row">
                      <span class="meta-label">首支 Key:</span>
                      <span class="meta-val font-mono">{maskKey(keys[0])}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
