import { useState, useEffect } from "preact/hooks";
import { Dialog } from "./Dialog";
import { normalizeKeys, normalizeModels } from "../../shared/utils";
import type { ProviderConfig, ProviderType } from "../../shared/types";

export interface EditorDialogProps {
  isOpen: boolean;
  onClose: () => void;
  provider: ProviderConfig | null;
  onSave: (p: ProviderConfig) => Promise<any>;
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
    } else {
      setProviderType("openai");
      setApiBase("");
      setTestPath("");
      setKeysText("");
      setModelsText("");
      setAlias("");
    }
  }, [provider, isOpen]);

  const handleSave = async () => {
    setError(null);
    if (!apiBase.trim()) {
      setError("请填写 API Base URL");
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
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || "保存失败");
    }
  };

  return (
    <Dialog
      id="editor-dialog"
      isOpen={isOpen}
      onClose={onClose}
      title={provider ? "编辑服务商" : "新增服务商"}
      footer={
        <>
          {error && <span id="editor-error" class="form-error modal-footer-error">{error}</span>}
          <button id="editor-save-btn" type="button" class="btn btn-primary" onClick={handleSave}>
            储存
          </button>
          <button type="button" class="btn btn-ghost" onClick={onClose}>
            取消
          </button>
        </>
      }
    >
      <div class="field">
        <label class="field-label" for="ed-type">
          接口格式 <span class="field-required">*</span>
        </label>
        <select
          id="ed-type"
          class="input-select"
          value={providerType}
          onChange={(e) =>
            setProviderType((e.target as HTMLSelectElement).value as ProviderType)
          }
        >
          <option value="openai">openai</option>
          <option value="anthropic">anthropic</option>
          <option value="google">google</option>
        </select>
      </div>

      <div class="field">
        <label class="field-label" for="ed-api-base">
          API Base URL <span class="field-required">*</span>
        </label>
        <input
          id="ed-api-base"
          type="text"
          class="input-text font-mono"
          value={apiBase}
          onInput={(e) => setApiBase((e.target as HTMLInputElement).value)}
          placeholder="https://api.openai.com/v1"
        />
      </div>

      <div class="field">
        <label class="field-label" for="ed-test-path">
          测试路径 {providerType !== "google" && <span class="field-required">*</span>}
        </label>
        <input
          id="ed-test-path"
          type="text"
          class="input-text font-mono"
          value={testPath}
          onInput={(e) => setTestPath((e.target as HTMLInputElement).value)}
          placeholder={providerType === "anthropic" ? "/messages" : "/chat/completions"}
        />
      </div>

      <div class="field">
        <label class="field-label" for="ed-alias">
          转发别名 (alias)
        </label>
        <input
          id="ed-alias"
          type="text"
          class="input-text"
          value={alias}
          onInput={(e) => setAlias((e.target as HTMLInputElement).value)}
          placeholder="例如: openai-main"
        />
      </div>

      <div class="field">
        <label class="field-label" for="ed-keys">
          API Keys <span class="field-required">*</span>
        </label>
        <textarea
          id="ed-keys"
          class="input-text input-mono textarea-scroll"
          rows={5}
          value={keysText}
          onInput={(e) => setKeysText((e.target as HTMLTextAreaElement).value)}
          placeholder="每行一支 API Key"
        />
      </div>

      <div class="field">
        <label class="field-label" for="ed-models">
          模型 <span class="field-required">*</span>
        </label>
        <textarea
          id="ed-models"
          class="input-text input-mono textarea-scroll"
          rows={3}
          value={modelsText}
          onInput={(e) => setModelsText((e.target as HTMLTextAreaElement).value)}
          placeholder="每行一个或逗号分隔，保存时会自动转为一行一个"
        />
      </div>
    </Dialog>
  );
}
