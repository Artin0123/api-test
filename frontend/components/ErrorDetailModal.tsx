import { Dialog } from "./Dialog";
import { CopyButton } from "./CopyButton";

export interface ErrorDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  errorCode?: number | string | null;
  errorMessage?: string;
  errorDetail?: Record<string, any> | string | null;
}


export function ErrorDetailModal({
  isOpen,
  onClose,
  title = "错误详情",
  subtitle = "",
  errorCode,
  errorMessage,
  errorDetail,
}: ErrorDetailModalProps) {
  if (!isOpen) return null;

  const entries =
    errorDetail && typeof errorDetail === "object"
      ? Object.entries(errorDetail)
      : [];

  const effMessage =
    errorMessage || (typeof errorDetail === "string" ? errorDetail : "");


  return (
    <Dialog
      id="errdetail-overlay"
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      className="modal-panel--wide"
    >
      <div id="errdetail-content" class="errdetail-content">
        {subtitle && <p id="errdetail-subtitle" class="muted">{subtitle}</p>}
        {errorCode != null && (
          <div class="errdetail-code" style={{ marginBottom: "1rem" }}>
            状态码: <strong>{errorCode}</strong>
          </div>
        )}
        {entries.length > 0 ? (
          <div class="errdetail-entries">
            {entries.map(([k, v]) => (
              <div key={k} class="errdetail-row" style={{ marginBottom: "0.75rem" }}>
                <div class="errdetail-key" style={{ fontWeight: 600, marginBottom: "0.25rem" }}>
                  {k}
                </div>
                <pre class="errdetail-val sample-pre">
                  {typeof v === "object" ? JSON.stringify(v, null, 2) : String(v)}
                </pre>
              </div>
            ))}
          </div>
        ) : effMessage ? (
          <div class="sample-block">
            <div class="sample-block-label" style={{ display: "flex", justifyContent: "space-between" }}>
              <span>错误讯息</span>
              <CopyButton value={effMessage} title="复制错误讯息" />
            </div>
            <pre class="sample-pre">{effMessage}</pre>
          </div>
        ) : (
          <p class="muted">（无错误详情）</p>
        )}
      </div>
    </Dialog>
  );
}
