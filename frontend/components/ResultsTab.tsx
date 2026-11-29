import { useState } from "preact/hooks";
import { maskKey, extractHost } from "../../shared/utils";
import { Dialog } from "./Dialog";

export interface ResultsTabProps {
  bundles?: any[];
  results?: any;
  isRunning: boolean;
  onRunNow: () => void;
  onCopy: (text: string) => void;
}

const COPY_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="13"
    height="13"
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

export function ResultsTab({
  bundles,
  results,
  isRunning,
  onRunNow,
  onCopy,
}: ResultsTabProps) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [openInvGroups, setOpenInvGroups] = useState<Record<string, boolean>>({});
  const [sampleData, setSampleData] = useState<{ model: string; sample: any } | null>(null);

  // Normalize input data
  let providerBundles: any[] = [];
  if (Array.isArray(bundles)) {
    providerBundles = bundles;
  } else if (Array.isArray(results)) {
    providerBundles = results;
  } else if (results && typeof results === "object") {
    const r = results.results || results;
    providerBundles = [
      {
        provider: {
          provider_type: r.provider_type || "openai",
          api_base: r.api_base || "",
        },
        fp: "default",
        host: extractHost(r.api_base || "OpenAI"),
        resultData: { exists: true, results: r },
      },
    ];
  }

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({
      ...prev,
      [key]: prev[key] === undefined ? false : !prev[key],
    }));
  };

  const toggleInvGroup = (key: string) => {
    setOpenInvGroups((prev) => ({
      ...prev,
      [key]: prev[key] === undefined ? false : !prev[key],
    }));
  };

  const withResults = providerBundles.filter(
    (b) => b.resultData?.exists && b.resultData?.results,
  );

  return (
    <section class="tab-panel active" id="tab-results">
      <div class="panel-head">
        <div>
          <div class="results-title-row">
            <h2>测试结果</h2>
            {isRunning && (
              <span id="results-running-badge" class="running-status">
                ⏳ 执行中
              </span>
            )}
          </div>
          <p class="muted">查看最新排程执行或手动执行的完整测试报表。</p>
        </div>
        <div class="panel-head-actions">
          <button
            id="run-now-btn"
            type="button"
            class="btn btn-primary"
            onClick={onRunNow}
          >
            立即执行 / 查看记录<span class="btn-ext" aria-hidden="true">↗</span>
          </button>
        </div>
      </div>

      {withResults.length === 0 ? (
        <div id="results-empty" class="state-card">
          {isRunning
            ? "测试正在进行中，尚无历史结果。"
            : "尚无测试结果，请先执行一次测试。"}
        </div>
      ) : (
        <div id="results-body">
          {withResults.map((bundle, bIdx) => {
            const { provider, host, resultData } = bundle;
            const r = resultData.results;
            const groupKey = bundle.fp || String(bIdx);
            const isGroupOpen = openGroups[groupKey] !== false; // default open

            const validKeys = r.valid_keys || [];
            const invalidGroups = Array.isArray(r.invalid_groups)
              ? r.invalid_groups
              : [];
            const provenModels = r.proven_working_models || [];
            const failedModels = r.failed_models || [];
            const modelPerf = r.model_performance || {};
            const perfModels = Object.keys(modelPerf).sort();

            const uploadedAt = r.uploaded_at
              ? new Date(r.uploaded_at).toLocaleString("zh-TW", {
                  hour12: false,
                })
              : "";

            return (
              <div
                key={groupKey}
                class={`result-group ${isGroupOpen ? "open" : ""}`}
              >
                <div
                  class="result-group-header"
                  tabIndex={0}
                  role="button"
                  aria-expanded={isGroupOpen}
                  onClick={() => toggleGroup(groupKey)}
                >
                  <div class="rgh-main">
                    <div class="rgh-top">
                      <div class="rgh-host" title={provider.api_base}>
                        {host || provider.alias || extractHost(provider.api_base)}
                      </div>
                      <span class="rgh-arrow">▼</span>
                    </div>
                    <div class="rgh-meta">
                      <span class="rgh-type">{provider.provider_type}</span>
                      {uploadedAt && (
                        <span class="rgh-time muted">上次更新：{uploadedAt}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div class="result-group-body">
                  {/* API Keys Section */}
                  <div class="result-section">
                    <div class="section-title">API Keys</div>
                    {validKeys.length > 0 && (
                      <div
                        class={`inv-group ${openInvGroups[`${groupKey}-2xx`] !== false ? "open" : ""}`}
                      >
                        <div
                          class="inv-group-header"
                          tabIndex={0}
                          role="button"
                          onClick={() => toggleInvGroup(`${groupKey}-2xx`)}
                        >
                          <span class="group-count count-ok">
                            {validKeys.length}
                          </span>
                          <span class="inv-group-sep" aria-hidden="true" />
                          <span class="inv-group-title">2XX 有效 KEY</span>
                          <span class="inv-group-toggle">▼</span>
                        </div>
                        <div class="inv-group-body">
                          {validKeys.map((k: string, kIdx: number) => (
                            <div key={kIdx} class="inv-key-item">
                              <span class="inv-key-mono">{maskKey(k)}</span>
                              <button
                                type="button"
                                class="btn btn-ghost btn-xs btn-icon copy-btn"
                                title="复制 KEY"
                                aria-label="复制 KEY"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onCopy(k);
                                }}
                              >
                                {COPY_SVG}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {invalidGroups.map((grp: any, gIdx: number) => {
                      const gKeys = Array.isArray(grp.api_keys)
                        ? grp.api_keys
                        : [];
                      const invKey = `${groupKey}-inv-${gIdx}`;
                      const isInvOpen = openInvGroups[invKey] !== false;
                      const title = `${grp.error_code || "Error"} ${grp.error_reason || "未知原因"}`;

                      return (
                        <div
                          key={gIdx}
                          class={`inv-group ${isInvOpen ? "open" : ""}`}
                        >
                          <div
                            class="inv-group-header"
                            tabIndex={0}
                            role="button"
                            onClick={() => toggleInvGroup(invKey)}
                          >
                            <span class="group-count count-fail">
                              {gKeys.length}
                            </span>
                            <span class="inv-group-sep" aria-hidden="true" />
                            <span class="inv-group-title" title={title}>
                              {title}
                            </span>
                            <span class="inv-group-toggle">▼</span>
                          </div>
                          <div class="inv-group-body">
                            {gKeys.map((k: string, kIdx: number) => (
                              <div key={kIdx} class="inv-key-item">
                                <span class="inv-key-mono">{maskKey(k)}</span>
                                <button
                                  type="button"
                                  class="btn btn-ghost btn-xs btn-icon copy-btn"
                                  title="复制 KEY"
                                  aria-label="复制 KEY"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onCopy(k);
                                  }}
                                >
                                  {COPY_SVG}
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Models Section */}
                  <div class="result-section">
                    <div class="section-title">模型</div>
                    {provenModels.length > 0 && (
                      <div
                        class={`inv-group ${openInvGroups[`${groupKey}-models-ok`] !== false ? "open" : ""}`}
                      >
                        <div
                          class="inv-group-header"
                          tabIndex={0}
                          role="button"
                          onClick={() => toggleInvGroup(`${groupKey}-models-ok`)}
                        >
                          <span class="group-count count-ok">
                            {provenModels.length}
                          </span>
                          <span class="inv-group-sep" aria-hidden="true" />
                          <span class="inv-group-title">有效模型</span>
                          <span class="inv-group-toggle">▼</span>
                        </div>
                        <div class="inv-group-body">
                          {provenModels.map((m: string, mIdx: number) => (
                            <div key={mIdx} class="inv-key-item">
                              <span class="inv-key-mono">{m}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {failedModels.length > 0 && (
                      <div
                        class={`inv-group ${openInvGroups[`${groupKey}-models-fail`] !== false ? "open" : ""}`}
                      >
                        <div
                          class="inv-group-header"
                          tabIndex={0}
                          role="button"
                          onClick={() => toggleInvGroup(`${groupKey}-models-fail`)}
                        >
                          <span class="group-count count-fail">
                            {failedModels.length}
                          </span>
                          <span class="inv-group-sep" aria-hidden="true" />
                          <span class="inv-group-title">失效模型</span>
                          <span class="inv-group-toggle">▼</span>
                        </div>
                        <div class="inv-group-body">
                          {failedModels.map((m: string, mIdx: number) => (
                            <div key={mIdx} class="inv-key-item">
                              <span class="inv-key-mono">{m}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Performance Section */}
                  {perfModels.length > 0 && (
                    <div class="result-section">
                      <div class="section-title">模型性能</div>
                      <div class="table-scroll">
                        <table class="data-table">
                          <thead>
                            <tr>
                              <th>模型</th>
                              <th>成功数</th>
                              <th>avg 总耗时</th>
                              <th>超时率</th>
                              <th>有思考</th>
                              <th>答案验证</th>
                              <th>Sample</th>
                            </tr>
                          </thead>
                          <tbody>
                            {perfModels.map((model) => {
                              const p = modelPerf[model];
                              const total =
                                p.avg_total != null ? `${p.avg_total}s` : "-";
                              const toRate =
                                p.timeout_rate != null
                                  ? `${(p.timeout_rate * 100).toFixed(1)}%`
                                  : "-";
                              const thinkRatio =
                                p.has_thinking_ratio != null
                                  ? `${(p.has_thinking_ratio * 100).toFixed(0)}%`
                                  : "-";
                              const hasSample =
                                p.sample &&
                                (p.sample.content ||
                                  p.sample.thinking ||
                                  p.sample.has_thinking);

                              return (
                                <tr key={model}>
                                  <td>
                                    <code>{model}</code>
                                  </td>
                                  <td>{p.sample_count ?? 0}</td>
                                  <td class="na">{total}</td>
                                  <td
                                    class={
                                      p.timeout_rate > 0.3 ? "fail" : "na"
                                    }
                                  >
                                    {toRate}
                                  </td>
                                  <td class="na">{thinkRatio}</td>
                                  <td>
                                    {p.answer_verified === true ? (
                                      <span
                                        class="ok"
                                        title="至少一次成功回应中包含 323"
                                      >
                                        ✓
                                      </span>
                                    ) : p.answer_verified === false ? (
                                      <span
                                        class="na"
                                        title="未包含预期答案"
                                      >
                                        ✗
                                      </span>
                                    ) : (
                                      <span class="na">-</span>
                                    )}
                                  </td>
                                  <td>
                                    {hasSample ? (
                                      <button
                                        type="button"
                                        class="btn btn-ghost btn-xs"
                                        onClick={() =>
                                          setSampleData({
                                            model,
                                            sample: p.sample,
                                          })
                                        }
                                      >
                                        查看
                                      </button>
                                    ) : (
                                      <span class="na">-</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {sampleData && (
        <Dialog
          isOpen={true}
          onClose={() => setSampleData(null)}
          title={`Sample: ${sampleData.model}`}
          className="modal-panel--wide"
          footer={
            <button
              type="button"
              class="btn btn-ghost"
              onClick={() => setSampleData(null)}
            >
              关闭
            </button>
          }
        >
          {sampleData.sample.thinking && (
            <div style={{ marginBottom: "1rem" }}>
              <h4 style={{ marginBottom: "0.5rem" }}>Thinking</h4>
              <pre
                style={{
                  background: "var(--bg-3)",
                  padding: "0.75rem",
                  borderRadius: "var(--radius-sm)",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-all",
                }}
              >
                {sampleData.sample.thinking}
              </pre>
            </div>
          )}
          {sampleData.sample.content && (
            <div>
              <h4 style={{ marginBottom: "0.5rem" }}>Content</h4>
              <pre
                style={{
                  background: "var(--bg-3)",
                  padding: "0.75rem",
                  borderRadius: "var(--radius-sm)",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-all",
                }}
              >
                {sampleData.sample.content}
              </pre>
            </div>
          )}
        </Dialog>
      )}
    </section>
  );
}
