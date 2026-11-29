import { useState, useEffect } from "preact/hooks";
import { Dialog } from "./Dialog";
import type { AppSettings } from "../../shared/types";

export interface SettingsDialogProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings | null;
  onSave: (patch: Partial<AppSettings>) => Promise<any>;
}

export function SettingsDialog({
  isOpen,
  onClose,
  settings,
  onSave,
}: SettingsDialogProps) {
  const [discordUrl, setDiscordUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [proxyPassword, setProxyPassword] = useState("");
  const [failThreshold, setFailThreshold] = useState("3");
  const [maxRetries, setMaxRetries] = useState("3");
  const [timeoutMs, setTimeoutMs] = useState("30000");
  const [error, setError] = useState<string | null>(null);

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

  const handleSave = async () => {
    setError(null);
    try {
      await onSave({
        discord_webhook_url: discordUrl.trim(),
        github_url: githubUrl.trim(),
        proxy_password: proxyPassword.trim(),
        proxy_fail_threshold: parseInt(failThreshold, 10),
        proxy_max_retries: parseInt(maxRetries, 10),
        proxy_upstream_timeout_ms: parseInt(timeoutMs, 10),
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
      title="全域设定"
      footer={
        <>
          {error && <span class="form-error modal-footer-error">{error}</span>}
          <button type="button" class="btn btn-primary" onClick={handleSave}>
            储存
          </button>
          <button type="button" class="btn btn-ghost" onClick={onClose}>
            取消
          </button>
        </>
      }
    >
      <div class="field">
        <label class="field-label" for="set-discord-url">
          Discord Webhook URL
        </label>
        <input
          id="set-discord-url"
          type="text"
          class="input-text"
          value={discordUrl}
          onInput={(e) => setDiscordUrl((e.target as HTMLInputElement).value)}
        />
      </div>

      <div class="field">
        <label class="field-label" for="set-github-url">
          GitHub Actions URL
        </label>
        <input
          id="set-github-url"
          type="text"
          class="input-text"
          value={githubUrl}
          onInput={(e) => setGithubUrl((e.target as HTMLInputElement).value)}
        />
      </div>

      <div class="field">
        <label class="field-label" for="set-proxy-password">
          代理转发密钥 (Proxy Password)
        </label>
        <input
          id="set-proxy-password"
          type="password"
          class="input-text"
          value={proxyPassword}
          onInput={(e) => setProxyPassword((e.target as HTMLInputElement).value)}
        />
      </div>

      <div class="settings-grid-3">
        <div class="field">
          <label class="field-label" for="set-proxy-fail-threshold">
            失败门槛
          </label>
          <input
            id="set-proxy-fail-threshold"
            type="number"
            class="input-text"
            value={failThreshold}
            onInput={(e) =>
              setFailThreshold((e.target as HTMLInputElement).value)
            }
          />
        </div>

        <div class="field">
          <label class="field-label" for="set-proxy-max-retries">
            最大重试
          </label>
          <input
            id="set-proxy-max-retries"
            type="number"
            class="input-text"
            value={maxRetries}
            onInput={(e) => setMaxRetries((e.target as HTMLInputElement).value)}
          />
        </div>

        <div class="field">
          <label class="field-label" for="set-proxy-timeout-ms">
            超时 (ms)
          </label>
          <input
            id="set-proxy-timeout-ms"
            type="number"
            class="input-text"
            value={timeoutMs}
            onInput={(e) => setTimeoutMs((e.target as HTMLInputElement).value)}
          />
        </div>
      </div>
    </Dialog>
  );
}
