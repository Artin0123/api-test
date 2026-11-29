import { render } from "preact";
import { useState, useEffect, useRef } from "preact/hooks";
import { api } from "./api";
import { ConfigTab } from "./components/ConfigTab";
import { ResultsTab } from "./components/ResultsTab";
import { DeadKeysTab } from "./components/DeadKeysTab";
import { ProxyTab } from "./components/ProxyTab";
import { LogsTab } from "./components/LogsTab";
import { SettingsDialog } from "./components/SettingsDialog";
import { EditorDialog } from "./components/EditorDialog";
import { providerFingerprint } from "../shared/utils";
import type { AppSettings, ProviderConfig, DeadKeyRecord, ProxyLogRecord } from "../shared/types";

export type TabKey = "config" | "results" | "deadkeys" | "proxy" | "logs";

export function App() {
  const [isSignedIn, setIsSignedIn] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has("mock")) return true;
      } catch {}
    }
    if (typeof localStorage !== "undefined") {
      return localStorage.getItem("atk_signed_in") === "1";
    }
    return false;
  });
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof document !== "undefined") {
      return (document.documentElement.getAttribute("data-theme") as "dark" | "light") || "dark";
    }
    return "dark";
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>("config");
  const [storageBackend, setStorageBackend] = useState<string>("d1");
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [deadKeys, setDeadKeys] = useState<DeadKeyRecord[]>([]);
  const [proxyProviders, setProxyProviders] = useState<any[]>([]);
  const [proxyLogs, setProxyLogs] = useState<ProxyLogRecord[]>([]);
  const [logsTotal, setLogsTotal] = useState<number>(0);
  const [resultsData, setResultsData] = useState<any>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingProviderIndex, setEditingProviderIndex] = useState<number | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [toasts, setToasts] = useState<
    {
      id: string;
      msg: string;
      type: "ok" | "fail" | "info";
      pending?: boolean;
      isVisible: boolean;
      isLeaving: boolean;
      timer?: any;
    }[]
  >([]);

  const reqSeqRef = useRef<number>(0);
  const toastSeqRef = useRef<number>(0);
  const isKvMode = storageBackend === "kv";

  const dismissToast = (id: string) => {
    setToasts((prev) => {
      const target = prev.find((t) => t.id === id);
      if (!target || target.isLeaving) return prev;
      if (target.timer) {
        clearTimeout(target.timer);
      }
      return prev.map((t) =>
        t.id === id
          ? { ...t, isVisible: false, isLeaving: true, timer: null }
          : t,
      );
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 300);
  };

  const showToast = (
    msg: string,
    options?:
      | { type?: "ok" | "fail" | "info"; duration?: number; pending?: boolean }
      | "ok"
      | "fail"
      | "info",
  ): string => {
    const opts =
      typeof options === "string" ? { type: options } : options || {};
    const type = opts.type || "info";
    const pending = !!opts.pending;
    const duration =
      opts.duration != null
        ? opts.duration
        : pending
          ? 0
          : type === "fail"
            ? 20000
            : 5000;
    const id = `toast_${++toastSeqRef.current}_${Date.now()}`;

    let timer: any = null;
    if (duration > 0) {
      timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
    }

    const newToast = {
      id,
      msg,
      type,
      pending,
      isVisible: false,
      isLeaving: false,
      timer,
    };

    setToasts((prev) => {
      const active = prev.filter((t) => !t.isLeaving && !t.pending);
      if (!pending && active.length >= 3) {
        const toDismiss = active[0];
        if (toDismiss) {
          dismissToast(toDismiss.id);
        }
      }
      return [...prev, newToast];
    });

    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        setToasts((prev) =>
          prev.map((t) => (t.id === id ? { ...t, isVisible: true } : t)),
        );
      });
    } else {
      setTimeout(() => {
        setToasts((prev) =>
          prev.map((t) => (t.id === id ? { ...t, isVisible: true } : t)),
        );
      }, 16);
    }

    return id;
  };


  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", next);
      try {
        localStorage.setItem("atk_theme", next);
      } catch {}
    }
  };

  const handleLogin = async () => {
    const pwd = authPassword.trim();
    if (!pwd) {
      setAuthError("请输入密码");
      return;
    }
    setAuthError(null);
    setIsLoggingIn(true);
    try {
      const res = await api.login(pwd);
      if (res?.ok) {
        setIsSignedIn(true);
        setAuthPassword("");
        try {
          localStorage.setItem("atk_signed_in", "1");
        } catch {}
        if (typeof document !== "undefined") {
          document.documentElement.classList.add("has-token");
        }
      } else {
        setAuthError(res?.error === "Unauthorized" ? "密码错误" : res?.error || "认证失败");
      }
    } catch (err: any) {
      setAuthError(err.message === "Unauthorized" ? "密码错误" : `认证失败：${err.message}`);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {}
    setIsSignedIn(false);
    try {
      localStorage.removeItem("atk_signed_in");
    } catch {}
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("has-token");
    }
  };

  const loadInitialData = async () => {
    try {
      const res = await api.getSettings();
      if (res?.ok && res.settings) {
        setSettings(res.settings);
        if (res.storage_backend) {
          setStorageBackend(res.storage_backend);
        }
      } else if (res?.status === 401 || res?.error === "Unauthorized") {
        setIsSignedIn(false);
        try {
          localStorage.removeItem("atk_signed_in");
        } catch {}
      }
    } catch (e) {
      console.error("load settings error", e);
    }
  };

  useEffect(() => {
    if (isSignedIn) {
      loadInitialData();
    }
  }, [isSignedIn]);

  const loadTabData = async (tab: TabKey) => {
    const seq = ++reqSeqRef.current;
    if (tab === "results") {
      try {
        const [statusRes, curSettingsRes] = await Promise.all([
          api.getRunStatus(),
          settings ? Promise.resolve({ ok: true, settings }) : api.getSettings(),
        ]);
        if (seq !== reqSeqRef.current) return;
        setIsRunning(!!statusRes?.running);

        const curSettings = curSettingsRes?.settings || settings;
        if (curSettings?.providers?.length) {
          const bundles = await Promise.all(
            curSettings.providers.map(async (p: ProviderConfig) => {
              const fp = await providerFingerprint(p.provider_type, p.api_base);
              const rRes = await api.getResults(fp);
              return {
                provider: p,
                fp,
                host: p.alias || (typeof window !== "undefined" ? p.api_base : ""),
                resultData: rRes || { exists: false },
              };
            }),
          );
          if (seq === reqSeqRef.current) {
            setResultsData(bundles);
          }
        } else {
          if (seq === reqSeqRef.current) {
            setResultsData([]);
          }
        }
      } catch (e) {
        console.error("load results error", e);
      }
    } else if (tab === "deadkeys") {
      const res = await api.getDeadKeys();
      if (seq === reqSeqRef.current && res?.ok && Array.isArray(res.dead_keys)) {
        setDeadKeys(res.dead_keys);
      }
    } else if (tab === "proxy" && !isKvMode) {
      const res = await api.getProxyState();
      if (seq === reqSeqRef.current && res?.ok && Array.isArray(res.providers)) {
        setProxyProviders(res.providers);
      }
    } else if (tab === "logs" && !isKvMode) {
      const res = await api.getProxyLogs();
      if (seq === reqSeqRef.current && res?.ok && Array.isArray(res.logs)) {
        setProxyLogs(res.logs);
        setLogsTotal(res.total || 0);
      }
    }
  };

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    loadTabData(tab);
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    if (!settings) return;
    const next = { ...settings, ...patch };
    const res = await api.saveSettings(next);
    if (res?.ok) {
      const updated = { ...next, version: res.version ?? next.version };
      setSettings(updated);
      showToast("设定已保存");
    } else {
      throw new Error(res?.error || "保存失败");
    }
  };

  const handleSaveProvider = async (p: ProviderConfig) => {
    if (!settings) return;
    const list = [...(settings.providers || [])];
    if (editingProviderIndex != null && editingProviderIndex >= 0) {
      list[editingProviderIndex] = p;
    } else {
      list.push(p);
    }
    const next = { ...settings, providers: list };
    const res = await api.saveSettings(next);
    if (res?.ok) {
      const updated = { ...next, version: res.version ?? next.version };
      setSettings(updated);
      showToast("来源配置已保存");
    } else {
      throw new Error(res?.error || "保存失败");
    }
  };

  const handleDeleteProvider = async (idx: number) => {
    if (!settings) return;
    if (!confirm("确认删除此来源配置？")) return;
    const list = settings.providers.filter((_, i) => i !== idx);
    const next = { ...settings, providers: list };
    const res = await api.saveSettings(next);
    if (res?.ok) {
      const updated = { ...next, version: res.version ?? next.version };
      setSettings(updated);
      showToast("来源已删除");
    }
  };

  const handleToggleDisabled = async (idx: number) => {
    if (!settings) return;
    const list = [...settings.providers];
    const item = list[idx];
    const isCurrentlyEnabled = item.enabled !== false;
    list[idx] = { ...item, enabled: !isCurrentlyEnabled };
    const next = { ...settings, providers: list };
    const res = await api.saveSettings(next);
    if (res?.ok) {
      const updated = { ...next, version: res.version ?? next.version };
      setSettings(updated);
      showToast(!isCurrentlyEnabled ? "已启用" : "已停用");
    }
  };

  const handleBulkToggle = async (indices: number[], enable: boolean) => {
    if (!settings || !indices.length) return;
    const indexSet = new Set(indices);
    const list = settings.providers.map((p, idx) => {
      if (indexSet.has(idx)) {
        return { ...p, enabled: enable };
      }
      return p;
    });
    const next = { ...settings, providers: list };
    const res = await api.saveSettings(next);
    if (res?.ok) {
      const updated = { ...next, version: res.version ?? next.version };
      setSettings(updated);
      showToast(enable ? "已启用选中来源" : "已停用选中来源");
    }
  };

  const providers = settings?.providers || [];

  if (!isSignedIn) {
    return (
      <div id="auth-overlay" class="auth-overlay active">
        <section class="auth-card">
          <div>
            <h1>API Key Tester</h1>
            <p class="muted">输入管理密码以继续。</p>
          </div>
          <div class="auth-row">
            <input
              type="password"
              id="auth-input"
              class="input-text input-mono"
              placeholder="ADMIN_PASSWORD"
              autocomplete="current-password"
              value={authPassword}
              onInput={(e) => setAuthPassword((e.target as HTMLInputElement).value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleLogin();
              }}
            />
            <button
              id="auth-btn"
              class="btn btn-primary"
              type="button"
              disabled={isLoggingIn}
              onClick={handleLogin}
            >
              {isLoggingIn ? "登入中..." : "登入"}
            </button>
          </div>
          {authError && (
            <p id="auth-error" class="form-error" role="alert">
              {authError}
            </p>
          )}
        </section>
      </div>
    );
  }

  return (
    <>

      <header class="topbar">
        <div class="topbar-left">
          <h1>API Key Tester</h1>
        </div>
        <button
          id="mobile-menu-btn"
          class="mobile-menu-btn"
          type="button"
          aria-label="Menu"
          aria-expanded={mobileMenuOpen ? "true" : "false"}
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          <svg
            viewBox="0 0 24 24"
            width="24"
            height="24"
            stroke="currentColor"
            stroke-width="2"
            fill="none"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <line x1="3" y1="12" x2="21" y2="12"></line>
            <line x1="3" y1="6" x2="21" y2="6"></line>
            <line x1="3" y1="18" x2="21" y2="18"></line>
          </svg>
        </button>
        <div
          id="topbar-menu-backdrop"
          class={`topbar-menu-backdrop hidden-desktop ${mobileMenuOpen ? "active" : ""}`}
          onClick={() => setMobileMenuOpen(false)}
        />
        <div id="topbar-menu" class={`topbar-menu ${mobileMenuOpen ? "open" : ""}`}>
          <div class="topbar-menu-header hidden-desktop">
            <span class="topbar-menu-title">选单</span>
            <button
              id="mobile-menu-close"
              class="btn-ghost btn-sm topbar-menu-close"
              type="button"
              onClick={() => setMobileMenuOpen(false)}
            >
              关闭
            </button>
          </div>
          <nav class="tabs">
            <button
              type="button"
              class={`tab-btn ${activeTab === "config" ? "active" : ""}`}
              data-tab="config"
              onClick={() => handleTabChange("config")}
            >
              来源管理
            </button>
            <button
              type="button"
              class={`tab-btn ${activeTab === "results" ? "active" : ""}`}
              data-tab="results"
              onClick={() => handleTabChange("results")}
            >
              测试结果
            </button>
            <button
              type="button"
              class={`tab-btn ${activeTab === "deadkeys" ? "active" : ""}`}
              data-tab="deadkeys"
              onClick={() => handleTabChange("deadkeys")}
            >
              失效密钥
            </button>
            {!isKvMode && (
              <button
                type="button"
                class={`tab-btn ${activeTab === "proxy" ? "active" : ""}`}
                data-tab="proxy"
                onClick={() => handleTabChange("proxy")}
              >
                轮询转发
              </button>
            )}
            {!isKvMode && (
              <button
                type="button"
                class={`tab-btn ${activeTab === "logs" ? "active" : ""}`}
                data-tab="logs"
                onClick={() => handleTabChange("logs")}
              >
                请求记录
              </button>
            )}
          </nav>
          <div class="topbar-actions">
            <button
              id="settings-btn"
              type="button"
              class="btn btn-secondary"
              onClick={() => setIsSettingsOpen(true)}
            >
              设定
            </button>
            <button
              id="theme-toggle"
              class="theme-toggle"
              type="button"
              title="切换深浅色"
              aria-label="切换深浅色模式"
              onClick={toggleTheme}
            >
              {theme === "dark" ? "🌙" : "☀️"}
            </button>
            <button
              id="logout-btn"
              class="btn btn-ghost"
              type="button"
              onClick={handleLogout}
            >
              登出
            </button>
          </div>
        </div>
      </header>

      <div class="workspace-wrap">
        <main class="workspace">
          {activeTab === "config" && (
            <ConfigTab
              providers={providers}
              onAdd={() => {
                setEditingProviderIndex(null);
                setIsEditorOpen(true);
              }}
              onEdit={(idx) => {
                setEditingProviderIndex(idx);
                setIsEditorOpen(true);
              }}
              onDelete={handleDeleteProvider}
              onToggleDisabled={handleToggleDisabled}
              onBulkEnable={(indices) => handleBulkToggle(indices, true)}
              onBulkDisable={(indices) => handleBulkToggle(indices, false)}
            />
          )}

          {activeTab === "results" && (
            <ResultsTab
              results={resultsData}
              isRunning={isRunning}
              onRunNow={() => {
                if (settings?.github_url) {
                  window.open(settings.github_url, "_blank");
                } else {
                  showToast("未设定 GitHub Actions URL，请至设定中配置");
                }
              }}
            />
          )}

          {activeTab === "deadkeys" && (
            <DeadKeysTab
              deadKeys={deadKeys}
              onDelete={async (id) => {
                await api.deleteDeadKey(id);
                loadTabData("deadkeys");
              }}
              onBulkDelete={async (ids) => {
                await api.deleteDeadKey(ids);
                loadTabData("deadkeys");
              }}
            />
          )}

          {!isKvMode && activeTab === "proxy" && (
            <ProxyTab
              providers={proxyProviders}
              onToast={showToast}
              onDismissToast={dismissToast}
              onTestKey={async (fp, id, model) => {
                const res = await api.testProxyKey(fp, id, model);
                loadTabData("proxy");
                return res;
              }}
              onDisableKey={async (fp, id) => {
                await api.disableProxyKey(fp, id);
                loadTabData("proxy");
              }}
              onRecoverKey={async (fp, id, all) => {
                await api.recoverProxyKey(fp, id, all);
                loadTabData("proxy");
              }}
              onCommitTests={async (fp, records) => {
                const res = await api.commitProxyTests(fp, records);
                loadTabData("proxy");
                return res;
              }}
            />
          )}

          {!isKvMode && activeTab === "logs" && (
            <LogsTab
              logs={proxyLogs}
              total={logsTotal}
              providers={settings?.providers || []}
              onRefresh={(params) =>
                api.getProxyLogs(params).then((r) => {
                  setProxyLogs(r.logs || []);
                  setLogsTotal(r.total || 0);
                })
              }
            />
          )}
        </main>
      </div>

      <SettingsDialog
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSave={handleSaveSettings}
        isKvMode={isKvMode}
      />

      <EditorDialog
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        provider={
          editingProviderIndex != null ? providers[editingProviderIndex] : null
        }
        onSave={handleSaveProvider}
      />

      <div id="proxy-toast-root" class="proxy-toast-stack" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            class={`proxy-toast proxy-toast--${t.type} ${t.isVisible ? "is-visible" : ""} ${t.isLeaving ? "is-leaving" : ""}`}
            role="status"
          >
            <span class="proxy-toast-msg">{t.msg}</span>
            <button
              class="proxy-toast-close"
              type="button"
              aria-label="关闭通知"
              onClick={() => dismissToast(t.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

// Mount to #app (or #preact-root fallback)
if (typeof document !== "undefined") {
  const mountPoint = document.getElementById("app") || document.getElementById("preact-root");
  if (mountPoint) {
    render(<App />, mountPoint);
  }
}
