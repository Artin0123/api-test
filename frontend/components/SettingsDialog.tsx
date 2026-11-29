import { useState, useEffect } from "preact/hooks";
import { Dialog } from "./Dialog";
import { Tooltip } from "./Tooltip";
import { COPY_SVG, EYE_SVG, EYE_OFF_SVG } from "./Icons";
import { copyText } from "../../shared/utils";
import type { AppSettings } from "../../shared/types";

export interface SettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings | null;
  onSave: (patch: Partial<AppSettings>) => Promise<any>;
  isKvMode?: boolean;
}

export function SettingsDialog({
  isOpen,
  onClose,
  settings,
  onSave,
  isKvMode = false,
}: SettingsDialogProps) {
  const [discordUrl, setDiscordUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [proxyPassword, setProxyPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [failThreshold, setFailThreshold] = useState("3");
  const [maxRetries, setMaxRetries] = useState("3");
  const [timeoutMs, setTimeoutMs] = useState("120000");
  const [testDiscordStatus, setTestDiscordStatus] = useState<string>("");
  const [isTestingDiscord, setIsTestingDiscord] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setDiscordUrl(settings.discord_webhook_url || "");
      setGithubUrl(settings.github_url || "");
      setProxyPassword(settings.proxy_password || "");
      setFailThreshold(String(settings.proxy_fail_threshold ?? 3));
      setMaxRetries(String(settings.proxy_max_retries ?? 3));
      setTimeoutMs(String(settings.proxy_upstream_timeout_ms ?? 120000));
    }
    setError(null);
    setTestDiscordStatus("");
  }, [settings, isOpen]);

  const handleTestDiscord = async () => {
    if (!discordUrl.trim()) {
      setTestDiscordStatus("请先填写 Discord Webhook URL");
      return;
    }
    setIsTestingDiscord(true);
    setTestDiscordStatus("测试发送中...");
    try {
      const res = await fetch(discordUrl.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: "🔔 来自 API Key Tester 的测试通知讯息！Webhook 运作正常。",
        }),
      });
      if (res.ok) {
        setTestDiscordStatus("测试成功，通知已送达！");
      } else {
        setTestDiscordStatus(`发送失败，HTTP ${res.status}`);
      }
    } catch (err: any) {
      setTestDiscordStatus(`发送异常: ${err?.message || "网络错误"}`);
    } finally {
      setIsTestingDiscord(false);
    }
  };

  const handleSave = async () => {
    setError(null);
    const patch: Partial<AppSettings> = {
      discord_webhook_url: discordUrl.trim(),
      github_url: githubUrl.trim(),
    };

    if (!isKvMode) {
      const thresholdNum = parseInt(failThreshold.trim(), 10);
      const retriesNum = parseInt(maxRetries.trim(), 10);
      const timeoutNum = parseInt(timeoutMs.trim(), 10);

      if (Number.isNaN(thresholdNum) || thresholdNum < 1 || thresholdNum > 20) {
        setError("失败禁用门槛必须介于 1 到 20 之间");
        return;
      }
      if (Number.isNaN(retriesNum) || retriesNum < 0 || retriesNum > 10) {
        setError("最多重试次数必须介于 0 到 10 之间");
        return;
      }
      if (Number.isNaN(timeoutNum) || timeoutNum < 1000 || timeoutNum > 600000) {
        setError("上游超时必须介于 1000 到 600000 毫秒之间");
        return;
      }

      patch.proxy_password = proxyPassword.trim();
      patch.proxy_fail_threshold = thresholdNum;
      patch.proxy_max_retries = retriesNum;
      patch.proxy_upstream_timeout_ms = timeoutNum;
    }

    try {
      await onSave(patch);
      onClose();
    } catch (err: any) {
      setError(err?.message || "保存失败");
    }
  };

  return (
    <Dialog
      id="settings-dialog"
      isOpen={isOpen}
      onClose={onClose}
      title="应用设定"
      footer={
        <div class="modal-footer-stack" style={{ width: "100%" }}>
          <div class="modal-footer-row">
            {error && (
              <span id="settings-error" class="form-error modal-footer-error" role="alert">
                {error}
              </span>
            )}
            <div class="modal-footer-actions">
              <button
                id="settings-save-btn"
                type="button"
                class="btn btn-primary"
                onClick={handleSave}
              >
                储存
              </button>
              <button
                id="settings-cancel-btn"
                type="button"
                class="btn btn-ghost"
                onClick={onClose}
              >
                取消
              </button>
            </div>
          </div>
        </div>
      }
    >
      <label class="field">
        <span class="field-label">Discord Webhook URL</span>
        <div class="field-row">
          <input
            type="url"
            id="set-discord-webhook"
            class="input-text font-mono"
            placeholder="https://discord.com/api/webhooks/..."
            value={discordUrl}
            onInput={(e) =>
              setDiscordUrl((e.target as HTMLInputElement).value)
            }
          />
          <button
            id="test-discord-btn"
            type="button"
            class="btn btn-secondary no-shrink"
            disabled={isTestingDiscord || !discordUrl.trim()}
            onClick={handleTestDiscord}
          >
            测试
          </button>
        </div>
        {testDiscordStatus && (
          <span
            class="muted"
            style={{ fontSize: "var(--text-xs)", marginTop: "0.25rem" }}
          >
            {testDiscordStatus}
          </span>
        )}
      </label>

      <label class="field">
        <span class="field-label">GitHub Actions URL</span>
        <input
          type="url"
          id="set-github-actions"
          class="input-text font-mono"
          placeholder="https://github.com/owner/repo/actions/workflows/main.yml"
          value={githubUrl}
          onInput={(e) =>
            setGithubUrl((e.target as HTMLInputElement).value)
          }
        />
      </label>

      <div
        id="settings-proxy-fields"
        class={`settings-proxy-fields ${isKvMode ? "hidden" : ""}`}
      >
        <div class="field">
          <label class="field-label" for="set-proxy-password">
            代理转发密钥
            <Tooltip content="必须与 ADMIN_PASSWORD 不同" />
          </label>
          <div class="field-row">
            <div class="input-secret-wrap">
              <input
                id="set-proxy-password"
                type={(showPassword ? "text" : "password") as any}
                class="input-text input-secret"
                autoComplete="new-password"
                spellcheck={false}
                value={proxyPassword}
                onInput={(e) =>
                  setProxyPassword((e.target as HTMLInputElement).value)
                }
              />
              <button
                id="set-proxy-password-toggle"
                class="input-secret-toggle"
                type="button"
                aria-label={showPassword ? "隐藏密码" : "显示密码"}
                title={showPassword ? "隐藏密码" : "显示密码"}
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? EYE_OFF_SVG : EYE_SVG}
              </button>
            </div>
            <button
              id="set-proxy-password-copy"
              class="btn btn-ghost btn-icon copy-btn proxy-url-copy no-shrink"
              type="button"
              aria-label="复制代理转发密钥"
              title="复制代理转发密钥"
              onClick={() => copyText(proxyPassword)}
            >
              {COPY_SVG}
            </button>
          </div>
        </div>

        <div class="settings-grid-3">
          <label class="field">
            <span class="field-label">失败禁用门槛</span>
            <input
              type="number"
              id="set-proxy-fail-threshold"
              class="input-text"
              min="1"
              max="20"
              value={failThreshold}
              onInput={(e) =>
                setFailThreshold((e.target as HTMLInputElement).value)
              }
            />
          </label>

          <label class="field">
            <span class="field-label">最多重试次数</span>
            <input
              type="number"
              id="set-proxy-max-retries"
              class="input-text"
              min="0"
              max="10"
              value={maxRetries}
              onInput={(e) =>
                setMaxRetries((e.target as HTMLInputElement).value)
              }
            />
          </label>

          <label class="field">
            <span class="field-label">上游超时 (ms)</span>
            <input
              type="number"
              id="set-proxy-timeout-ms"
              class="input-text"
              min="1000"
              max="600000"
              step="1000"
              value={timeoutMs}
              onInput={(e) =>
                setTimeoutMs((e.target as HTMLInputElement).value)
              }
            />
          </label>
        </div>
      </div>
    </Dialog>
  );
}
