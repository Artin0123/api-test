import { useState, useEffect } from "preact/hooks";
import { Dialog } from "./Dialog";
import { normalizeKeys, normalizeModels } from "../../shared/utils";
import type { ProviderConfig, ProviderType, CustomHeader } from "../../shared/types";
import type { ComponentChildren } from "preact";

export interface EditorDialogProps {
  isOpen: boolean;
  onClose: () => void;
  provider: ProviderConfig | null;
  onSave: (p: ProviderConfig) => Promise<any>;
}

const TRASH_SVG = (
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
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    <line x1="10" y1="11" x2="10" y2="17" />
    <line x1="14" y1="11" x2="14" y2="17" />
  </svg>
);

function InfoIcon({ tooltip }: { tooltip: ComponentChildren }) {
  return (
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
      <span class="info-tooltip">{tooltip}</span>
    </span>
  );
}

export function EditorDialog({
  isOpen,
  onClose,
  provider,
  onSave,
}: EditorDialogProps) {
  const [providerType, setProviderType] = useState<ProviderType>("openai");
  const [apiBase, setApiBase] = useState("");
  const [testPath, setTestPath] = useState("");
  const [keysText, setKeysText] = useState("");
  const [modelsText, setModelsText] = useState("");
  const [alias, setAlias] = useState("");
  const [extraBody, setExtraBody] = useState("");
  const [customHeaders, setCustomHeaders] = useState<CustomHeader[]>([]);
  const [maxConcurrency, setMaxConcurrency] = useState<string>("");
  const [keysSearch, setKeysSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (provider) {
      setProviderType(provider.provider_type || "openai");
      setApiBase(provider.api_base || "");
      setTestPath(provider.test_path || "");
      setKeysText(
        typeof provider.keys === "string"
          ? provider.keys
          : Array.isArray(provider.keys)
            ? (provider.keys as string[]).join("\n")
            : "",
      );
      setModelsText(
        typeof provider.models === "string"
          ? provider.models
          : Array.isArray(provider.models)
            ? (provider.models as string[]).join("\n")
            : "",
      );
      setAlias(provider.alias || "");
      setExtraBody(provider.extra_body || "");
      setCustomHeaders(
        Array.isArray(provider.custom_headers)
          ? provider.custom_headers.map((h) => ({ ...h }))
          : [],
      );
      setMaxConcurrency(
        provider.max_concurrency != null
          ? String(provider.max_concurrency)
          : "",
      );
    } else {
      setProviderType("openai");
      setApiBase("");
      setTestPath("");
      setKeysText("");
      setModelsText("");
      setAlias("");
      setExtraBody("");
      setCustomHeaders([]);
      setMaxConcurrency("");
    }
    setKeysSearch("");
    setError(null);
  }, [provider, isOpen]);

  const handleTypeChange = (newType: ProviderType) => {
    setProviderType(newType);
    if (newType === "google") {
      setTestPath("");
    } else if (!testPath) {
      setTestPath(newType === "anthropic" ? "/v1/messages" : "/v1/chat/completions");
    }
  };

  const handleSortKeys = () => {
    const lines = keysText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const sorted = [...new Set(lines)].sort();
    setKeysText(sorted.join("\n"));
  };

  const handleExportKeys = () => {
    if (!keysText.trim()) return;
    const blob = new Blob([keysText], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${alias.trim() || providerType}-keys.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const searchMatches = keysSearch.trim()
    ? keysText.split("\n").filter((l) => l.includes(keysSearch.trim())).length
    : 0;

  const handleAddHeader = () => {
    setCustomHeaders([...customHeaders, { key: "", value: "" }]);
  };

  const handleRemoveHeader = (idx: number) => {
    setCustomHeaders(customHeaders.filter((_, i) => i !== idx));
  };

  const handleHeaderChange = (
    idx: number,
    field: "key" | "value",
    val: string,
  ) => {
    const next = [...customHeaders];
    next[idx][field] = val;
    setCustomHeaders(next);
  };

  let extraBodyStatus = "";
  if (extraBody.trim()) {
    try {
      JSON.parse(extraBody.trim());
      extraBodyStatus = "JSON 格式正确";
    } catch {
      extraBodyStatus = "JSON 语法错误";
    }
  }

  const handleSave = async () => {
    setError(null);
    if (!apiBase.trim()) {
      setError("请填写 API Base URL");
      return;
    }

    if (providerType !== "google" && !testPath.trim()) {
      setError("请填写测试路径");
      return;
    }

    const normKeys = normalizeKeys(keysText);
    if (!normKeys) {
      setError("请至少填写一支 API Key");
      return;
    }

    const normModels = normalizeModels(modelsText);
    if (!normModels) {
      setError("请至少填写一个模型");
      return;
    }

    const validHeaders = customHeaders
      .map((h) => ({ key: h.key.trim(), value: h.value.trim() }))
      .filter((h) => h.key && h.value);

    let parsedConcurrency: number | undefined;
    if (maxConcurrency.trim()) {
      const num = parseInt(maxConcurrency.trim(), 10);
      if (Number.isInteger(num) && num >= 1 && num <= 200) {
        parsedConcurrency = num;
      }
    }

    try {
      await onSave({
        ...(provider || {}),
        name: alias.trim() || providerType,
        provider_type: providerType,
        api_base: apiBase.trim(),
        test_path: testPath.trim(),
        keys: normKeys,
        models: normModels,
        alias: alias.trim(),
        enabled: provider ? provider.enabled !== false : true,
        extra_body: extraBody.trim() || undefined,
        custom_headers: validHeaders.length ? validHeaders : undefined,
        max_concurrency: parsedConcurrency,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || "保存失败");
    }
  };

  return (
    <Dialog
      id="editor-overlay"
      isOpen={isOpen}
      onClose={onClose}
      title={provider ? "编辑服务商" : "新增服务商"}
      footer={
        <div class="modal-footer-stack" style={{ width: "100%" }}>
          <div class="modal-footer-row">
            {error && (
              <span id="editor-error" class="form-error modal-footer-error" role="alert">
                {error}
              </span>
            )}
            <div class="modal-footer-actions">
              <button
                id="editor-save-btn"
                type="button"
                class="btn btn-primary"
                onClick={handleSave}
              >
                储存
              </button>
              <button
                id="editor-cancel-btn"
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
        <span class="field-label">
          <span class="field-label-title">
            接口格式<span class="field-required" aria-hidden="true">*</span>
          </span>
          <InfoIcon
            tooltip={
              <>
                OpenAI / Anthropic 需填写「测试路径」；Google 自动补全{" "}
                <code>/v1beta/models/{`{model}`}:generateContent</code>
              </>
            }
          />
        </span>
        <select
          id="ed-provider-type"
          class="input-select"
          aria-required="true"
          value={providerType}
          onChange={(e) =>
            handleTypeChange((e.target as HTMLSelectElement).value as ProviderType)
          }
        >
          <option value="openai">openai</option>
          <option value="google">google</option>
          <option value="anthropic">anthropic</option>
        </select>
      </label>

      <label class="field">
        <span class="field-label">
          <span class="field-label-title">
            API Base URL<span class="field-required" aria-hidden="true">*</span>
          </span>
        </span>
        <input
          type="url"
          id="ed-api-base"
          class="input-text font-mono"
          placeholder="https://api.openai.com"
          aria-required="true"
          value={apiBase}
          onInput={(e) => setApiBase((e.target as HTMLInputElement).value)}
        />
      </label>

      <label class="field">
        <span class="field-label">
          转发别名
          <InfoIcon tooltip="小写英文、数字与连字号；留空表示不转发" />
        </span>
        <input
          type="text"
          id="ed-alias"
          class="input-text"
          placeholder="openai"
          spellcheck={false}
          autocomplete="off"
          value={alias}
          onInput={(e) => setAlias((e.target as HTMLInputElement).value)}
        />
      </label>

      {providerType !== "google" && (
        <label class="field" id="ed-test-path-field">
          <span class="field-label">
            <span class="field-label-title">
              测试路径<span class="field-required" aria-hidden="true">*</span>
            </span>
          </span>
          <input
            type="text"
            id="ed-test-path"
            class="input-text font-mono"
            placeholder={
              providerType === "anthropic"
                ? "/v1/messages"
                : "/v1/chat/completions"
            }
            spellcheck={false}
            autocomplete="off"
            value={testPath}
            onInput={(e) => setTestPath((e.target as HTMLInputElement).value)}
          />
        </label>
      )}

      <div class="field">
        <label class="field-label" for="ed-keys">
          <span class="field-label-title">
            API Keys<span class="field-required" aria-hidden="true">*</span>
          </span>
          <InfoIcon tooltip="一行一个" />
        </label>
        <div class="keys-toolbar">
          <div class="keys-search-wrap">
            <input
              type="search"
              id="ed-keys-search"
              class="input-text input-mono keys-search"
              placeholder="sk-..."
              aria-label="搜索密钥"
              spellcheck={false}
              autocomplete="off"
              value={keysSearch}
              onInput={(e) =>
                setKeysSearch((e.target as HTMLInputElement).value)
              }
            />
            {keysSearch.trim() && (
              <span id="ed-keys-search-count" class="keys-search-count">
                {searchMatches} 个匹配
              </span>
            )}
          </div>
          <button
            id="ed-sort-keys-btn"
            class="btn btn-secondary btn-xs"
            type="button"
            onClick={handleSortKeys}
          >
            预设排序
          </button>
          <button
            id="ed-export-keys-btn"
            class="btn btn-secondary btn-xs"
            type="button"
            onClick={handleExportKeys}
          >
            导出
          </button>
        </div>
        <textarea
          id="ed-keys"
          class="input-textarea lined-textarea font-mono"
          spellcheck={false}
          rows={5}
          placeholder={"sk-xxxxxxxxxxxxxxxx\nsk-yyyyyyyyyyyyyyyy"}
          aria-required="true"
          value={keysText}
          onInput={(e) =>
            setKeysText((e.target as HTMLTextAreaElement).value)
          }
        />
      </div>

      <label class="field">
        <span class="field-label">
          <span class="field-label-title">
            模型<span class="field-required" aria-hidden="true">*</span>
          </span>
          <InfoIcon tooltip="一行一个或逗号分隔，保存时会自动转为一行一个" />
        </span>
        <textarea
          id="ed-models"
          class="input-textarea lined-textarea font-mono"
          spellcheck={false}
          rows={3}
          placeholder={"gpt-4o\ngpt-4.1\ngpt-4.1-mini"}
          aria-required="true"
          value={modelsText}
          onInput={(e) =>
            setModelsText((e.target as HTMLTextAreaElement).value)
          }
        />
      </label>

      <label class="field">
        <span class="field-label">
          额外请求体
          <InfoIcon tooltip="选填，键直接覆盖请求体同名键" />
          {extraBodyStatus && (
            <span id="ed-extra-body-status" class="json-status">
              {extraBodyStatus}
            </span>
          )}
        </span>
        <textarea
          id="ed-extra-body"
          class="input-textarea lined-textarea font-mono"
          spellcheck={false}
          rows={2}
          placeholder='{"temperature": 0.7, "enable_thinking": true}'
          value={extraBody}
          onInput={(e) =>
            setExtraBody((e.target as HTMLTextAreaElement).value)
          }
        />
      </label>

      <div class="field">
        <span class="field-label">
          请求头
          <InfoIcon tooltip="选填，附加的请求头" />
        </span>
        <div id="ed-headers-container" class="custom-headers-container">
          {customHeaders.map((hdr, hIdx) => (
            <div key={hIdx} class="custom-header-row">
              <input
                type="text"
                class="input-text"
                autocomplete="off"
                spellcheck={false}
                placeholder="X-Custom-Auth"
                aria-label="请求头名称"
                value={hdr.key}
                onInput={(e) =>
                  handleHeaderChange(
                    hIdx,
                    "key",
                    (e.target as HTMLInputElement).value,
                  )
                }
              />
              <input
                type="text"
                class="input-text"
                autocomplete="off"
                spellcheck={false}
                aria-label="请求头值"
                placeholder="header value"
                value={hdr.value}
                onInput={(e) =>
                  handleHeaderChange(
                    hIdx,
                    "value",
                    (e.target as HTMLInputElement).value,
                  )
                }
              />
              <button
                type="button"
                class="btn btn-danger-icon"
                title="删除"
                aria-label="删除此请求头"
                onClick={() => handleRemoveHeader(hIdx)}
              >
                {TRASH_SVG}
              </button>
            </div>
          ))}
        </div>
        <button
          id="ed-add-header-btn"
          class="btn btn-secondary btn-xs add-header-btn"
          type="button"
          onClick={handleAddHeader}
        >
          + 添加请求头
        </button>
      </div>

      <label class="field">
        <span class="field-label">
          最大并发
          <InfoIcon tooltip="选填，正整数，覆盖全局预设值（脚本默认: 2）" />
        </span>
        <input
          type="number"
          id="ed-max-concurrency"
          class="input-text input-concurrency"
          placeholder="2"
          min="1"
          max="200"
          value={maxConcurrency}
          onInput={(e) =>
            setMaxConcurrency((e.target as HTMLInputElement).value)
          }
        />
      </label>
    </Dialog>
  );
}
