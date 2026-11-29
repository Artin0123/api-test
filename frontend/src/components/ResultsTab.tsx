import { maskKey } from "../../../shared/utils";

export interface ResultsTabProps {
  results: any;
  isRunning: boolean;
  onRunNow: () => void;
  onCopy: (text: string) => void;
}

export function ResultsTab({
  results,
  isRunning,
  onRunNow,
  onCopy,
}: ResultsTabProps) {
  const invalidGroups = Array.isArray(results?.invalid_groups)
    ? results.invalid_groups
    : [];
  const validKeys = Array.isArray(results?.valid_keys) ? results.valid_keys : [];
  const provenModels = Array.isArray(results?.proven_working_models)
    ? results.proven_working_models
    : [];
  const failedModels = Array.isArray(results?.failed_models)
    ? results.failed_models
    : [];

  return (
    <section class="tab-panel active">
      <div class="panel-head">
        <div>
          <h2>测试结果</h2>
          <p class="muted">查看最新排程执行或手动执行的完整测试报表。</p>
        </div>
        <div class="results-actions">
          {isRunning && (
            <span class="badge badge-warning" id="results-running-badge">
              执行中...
            </span>
          )}
          <button
            type="button"
            id="run-now-btn"
            class="btn btn-primary"
            onClick={onRunNow}
          >
            立即执行 / 查看记录
          </button>
        </div>
      </div>

      <div class="results-container">
        {!results ? (
          <p class="muted">尚未载入测试结果或尚无执行纪录。</p>
        ) : (
          <div>
            <div class="section-title">API Keys</div>
            <div class="key-summary-grid">
              <div class="key-summary-card">
                <h4>
                  2XX 有效 KEY
                  <span class="group-count count-ok">{validKeys.length}</span>
                </h4>
                {validKeys.length === 0 ? (
                  <p class="mono-list muted">(none)</p>
                ) : (
                  <ul class="key-list">
                    {validKeys.map((k: string, idx: number) => (
                      <li key={idx} class="key-item">
                        <span class="inv-key-mono">{maskKey(k)}</span>
                        <button
                          type="button"
                          class="btn-icon btn-xs"
                          onClick={() => onCopy(k)}
                          title="复制 KEY"
                        >
                          📋
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {invalidGroups.map((grp: any, idx: number) => {
                const keys = Array.isArray(grp.api_keys) ? grp.api_keys : [];
                return (
                  <div key={idx} class="key-summary-card key-summary-card--fail">
                    <h4>
                      {grp.error_code} {grp.error_reason || "Error"}
                      <span class="group-count count-fail">{keys.length}</span>
                    </h4>
                    <ul class="key-list">
                      {keys.map((k: string, kIdx: number) => (
                        <li key={kIdx} class="key-item">
                          <span class="inv-key-mono">{maskKey(k)}</span>
                          <button
                            type="button"
                            class="btn-icon btn-xs"
                            onClick={() => onCopy(k)}
                            title="复制 KEY"
                          >
                            📋
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>

            <div class="section-title">模型性能</div>
            <div class="model-summary-row">
              <div class="model-badge-group">
                <span class="badge badge-success">有效</span>
                <span class="group-count count-ok">{provenModels.length}</span>
                {provenModels.map((m: string) => (
                  <span key={m} class="tag">
                    {m}
                  </span>
                ))}
              </div>
              {failedModels.length > 0 && (
                <div class="model-badge-group">
                  <span class="badge badge-danger">失效</span>
                  <span class="group-count count-fail">{failedModels.length}</span>
                  {failedModels.map((m: string) => (
                    <span key={m} class="tag tag--danger">
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
