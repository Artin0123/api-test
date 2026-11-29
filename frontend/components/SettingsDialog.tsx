import { useState, useEffect } from "preact/hooks";
import { Dialog } from "./Dialog";
import type { AppSettings } from "../../shared/types";

export interface SettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings | null;
  onSave: (patch: Partial<AppSettings>) => Promise<any>;
}

const EYE_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="15"
    height="15"
    stroke="currentColor"
    stroke-width="2"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EYE_OFF_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="15"
    height="15"
    stroke="currentColor"
    stroke-width="2"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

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

export function SettingsDialog({
  isOpen,
  onClose,
  settings,
  onSave,
}: SettingsDialogProps) {
  const [discordUrl, setDiscordUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [proxyPassword, setProxyPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [failThreshold, setFailThreshold] = useState("3");
  const [maxRetries, setMaxRetries] = useState("3");
  const [timeoutMs, setTimeoutMs] = useState("30000");
  const [error, setError] = useState<string | null>(null);
  const [testDiscordMsg, setTestDiscordMsg] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setDiscordUrl(settings.discord_webhook_url || "");
      setGithubUrl(settings.github_url || "");
      setProxyPassword(settings.proxy_password || "");
      setFailThreshold(String(settings.proxy_fail_threshold ?? 3));
      setMaxRetries(String(settings.proxy_max_retries ?? 3));
      setTimeoutMs(String(settings.proxy_upstream_timeout_ms ?? 30000));
    }
  }, [settings, isOpen]);

  const handleTestDiscord = async () => {
    if (!discordUrl.trim()) {
      setError("请先输入 Discord Webhook URL");
      return;
    }
    setError(null);
    setTestDiscordMsg("测试发送中...");
    try {
      const res = await fetch(discordUrl.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "API Key Tester 测试通知" }),
      });
      if (res.ok || res.status === 204) {
        setTestDiscordMsg("测试发送成功！");
      } else {
        setTestDiscordMsg(`发送失败 (HTTP ${res.status})`);
      }
    } catch (e: any) {
      setTestDiscordMsg(`发送失败: ${e.message}`);
    }
    setTimeout(() => setTestDiscordMsg(null), 3000);
  };

  const handleSave = async () => {
    setError(null);
    try {
      await onSave({
        discord_webhook_url: discordUrl.trim(),
        github_url: githubUrl.trim(),
        proxy_password: proxyPassword.trim(),
        proxy_fail_threshold: parseInt(failThreshold, 10) || 3,
        proxy_max_retries: parseInt(maxRetries, 10) || 3,
        proxy_upstream_timeout_ms: parseInt(timeoutMs, 10) || 30000,
      });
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
        <>
          {error && <span id="settings-error" class="form-error modal-footer-error">{error}</span>}
          <button id="settings-save-btn" type="button" class="btn btn-primary" onClick={handleSave}>
            储存
          </button>
          <button id="settings-cancel-btn" type="button" class="btn btn-ghost" onClick={onClose}>
            取消
          </button>
        </>
      }
    >
      <label class="field">
        <span class="field-label">Discord Webhook URL</span>
        <div class="field-row">
          <input
            id="set-discord-url"
            type="url"
            class="input-text"
            placeholder="https://discord.com/api/webhooks/..."
            value={discordUrl}
            onInput={(e) => setDiscordUrl((e.target as HTMLInputElement).value)}
          />
          <button
            id="test-discord-btn"
            class="btn btn-secondary no-shrink"
            type="button"
            onClick={handleTestDiscord}
          >
            测试
          </button>
        </div>
        {testDiscordMsg && (
          <span class="form-ok" style={{ marginTop: "0.25rem", fontSize: "var(--text-xs)" }}>
            {testDiscordMsg}
          </span>
        )}
      </label>

      <label class="field">
        <span class="field-label">GitHub Actions URL</span>
        <input
          id="set-github-url"
          type="url"
          class="input-text"
          placeholder="https://github.com/owner/repo/actions/workflows/main.yml"
          value={githubUrl}
          onInput={(e) => setGithubUrl((e.target as HTMLInputElement).value)}
        />
      </label>

      <div id="settings-proxy-fields" class="settings-proxy-fields">
        <div class="field">
          <label class="field-label" for="set-proxy-password">
            代理转发密钥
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
              <span class="info-tooltip">必须与 ADMIN_PASSWORD 不同</span>
            </span>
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
              onClick={() => {
                if (typeof navigator !== "undefined" && navigator.clipboard) {
                  navigator.clipboard.writeText(proxyPassword);
                }
              }}
            >
              {COPY_SVG}
            </button>
          </div>
        </div>

        <div class="settings-grid-3">
          <label class="field">
            <span class="field-label">失败禁用门槛</span>
            <input
              id="set-proxy-fail-threshold"
              type="number"
              class="input-text"
              min="1"
              step="1"
              placeholder="3"
              value={failThreshold}
              onInput={(e) =>
                setFailThreshold((e.target as HTMLInputElement).value)
              }
            />
          </label>

          <label class="field">
            <span class="field-label">最多重试次数</span>
            <input
              id="set-proxy-max-retries"
              type="number"
              class="input-text"
              min="0"
              max="3"
              step="1"
              placeholder="3"
              value={maxRetries}
              onInput={(e) =>
                setMaxRetries((e.target as HTMLInputElement).value)
              }
            />
          </label>

          <label class="field">
            <span class="field-label">上游超时 (ms)</span>
            <input
              id="set-proxy-timeout-ms"
              type="number"
              class="input-text"
              min="1000"
              max="600000"
              step="1000"
              placeholder="120000"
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
