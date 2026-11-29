import { render } from "preact";
import { useState, useEffect } from "preact/hooks";
import { api } from "./api";
import { ConfigTab } from "./components/ConfigTab";
import { ResultsTab } from "./components/ResultsTab";
import { DeadKeysTab } from "./components/DeadKeysTab";
import { ProxyTab } from "./components/ProxyTab";
import { LogsTab } from "./components/LogsTab";
import { SettingsDialog } from "./components/SettingsDialog";
import { EditorDialog } from "./components/EditorDialog";
import type { AppSettings, ProviderConfig, DeadKeyRecord, ProxyLogRecord } from "../../shared/types";

export type TabKey = "config" | "results" | "deadkeys" | "proxy" | "logs";

export function App() {
  const [activeTab, setActiveTab] = useState<TabKey>("config");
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
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const loadInitialData = async () => {
    try {
      const res = await api.getSettings();
      if (res?.ok && res.settings) {
        setSettings(res.settings);
      }
    } catch (e) {
      console.error("load settings error", e);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const loadTabData = async (tab: TabKey) => {
    if (tab === "deadkeys") {
      const res = await api.getDeadKeys();
      if (res?.ok && Array.isArray(res.dead_keys)) {
        setDeadKeys(res.dead_keys);
      }
    } else if (tab === "proxy") {
      const res = await api.getProxyState();
      if (res?.ok && Array.isArray(res.providers)) {
        setProxyProviders(res.providers);
      }
    } else if (tab === "logs") {
      const res = await api.getProxyLogs();
      if (res?.ok && Array.isArray(res.logs)) {
        setProxyLogs(res.logs);
        setLogsTotal(res.total || 0);
      }
    }
  };

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab);
    loadTabData(tab);
  };

  const handleSaveSettings = async (patch: Partial<AppSettings>) => {
    if (!settings) return;
    const next = { ...settings, ...patch };
    const res = await api.saveSettings(next);
    if (res?.ok) {
      setSettings(res.settings || next);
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
      setSettings(res.settings || next);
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
      setSettings(res.settings || next);
      showToast("来源已删除");
    }
  };

  const handleToggleDisabled = async (idx: number) => {
    if (!settings) return;
    const list = [...settings.providers];
    const item = list[idx];
    list[idx] = { ...item, disabled: !item.disabled };
    const next = { ...settings, providers: list };
    const res = await api.saveSettings(next);
    if (res?.ok) {
      setSettings(res.settings || next);
      showToast(list[idx].disabled ? "已停用" : "已启用");
    }
  };

  const providers = settings?.providers || [];

  return (
    <div class="app">
      <header class="topbar">
        <div class="topbar-left">
          <h1>API Key Tester</h1>
        </div>
        <div class="topbar-menu">
          <nav class="tabs">
            <button
              type="button"
              class={`tab-btn ${activeTab === "config" ? "active" : ""}`}
              onClick={() => handleTabChange("config")}
            >
              来源管理
            </button>
            <button
              type="button"
              class={`tab-btn ${activeTab === "results" ? "active" : ""}`}
              onClick={() => handleTabChange("results")}
            >
              测试结果
            </button>
            <button
              type="button"
              class={`tab-btn ${activeTab === "deadkeys" ? "active" : ""}`}
              onClick={() => handleTabChange("deadkeys")}
            >
              失效密钥
            </button>
            <button
              type="button"
              class={`tab-btn ${activeTab === "proxy" ? "active" : ""}`}
              onClick={() => handleTabChange("proxy")}
            >
              轮询转发
            </button>
            <button
              type="button"
              class={`tab-btn ${activeTab === "logs" ? "active" : ""}`}
              onClick={() => handleTabChange("logs")}
            >
              请求记录
            </button>
          </nav>
          <div class="topbar-actions">
            <button
              type="button"
              class="btn btn-secondary"
              onClick={() => setIsSettingsOpen(true)}
            >
              设定
            </button>
          </div>
        </div>
      </header>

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
          />
        )}

        {activeTab === "results" && (
          <ResultsTab
            results={resultsData}
            isRunning={isRunning}
            onRunNow={() => showToast("已触发执行测试")}
            onCopy={(val) => {
              navigator.clipboard?.writeText(val);
              showToast("已复制到剪贴簿");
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
              for (const id of ids) await api.deleteDeadKey(id);
              loadTabData("deadkeys");
            }}
          />
        )}

        {activeTab === "proxy" && (
          <ProxyTab
            providers={proxyProviders}
            onTestKey={async (fp, id, model) => {
              const res = await api.testProxyKey(fp, id, model);
              showToast(res.ok ? "测试通过" : `测试失败: ${res.error || ""}`);
              loadTabData("proxy");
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
              await api.commitProxyTests(fp, records);
              loadTabData("proxy");
            }}
          />
        )}

        {activeTab === "logs" && (
          <LogsTab
            logs={proxyLogs}
            total={logsTotal}
            onRefresh={(params) => api.getProxyLogs(params).then((r) => setProxyLogs(r.logs || []))}
            onViewDetail={(log) => alert(JSON.stringify(log, null, 2))}
          />
        )}
      </main>

      <SettingsDialog
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSave={handleSaveSettings}
      />

      <EditorDialog
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        provider={
          editingProviderIndex != null ? providers[editingProviderIndex] : null
        }
        onSave={handleSaveProvider}
      />

      {toastMsg && (
        <div class="proxy-toast-stack">
          <div class="proxy-toast">
            <span class="proxy-toast-msg">{toastMsg}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// Mount to #app if exists in modern SPA mode
if (typeof document !== "undefined") {
  const mountPoint = document.getElementById("preact-root");
  if (mountPoint) {
    render(<App />, mountPoint);
  }
}
