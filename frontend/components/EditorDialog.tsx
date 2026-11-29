import { useState, useEffect, useRef } from "preact/hooks";
import { Dialog } from "./Dialog";
import { CustomSelect } from "./CustomSelect";
import { LinedTextarea } from "./LinedTextarea";
import { Tooltip } from "./Tooltip";
import { TRASH_SVG, SEARCH_NEXT_SVG } from "./Icons";
import { normalizeKeys, normalizeModels } from "../../shared/utils";
import type { ProviderConfig, ProviderType, CustomHeader } from "../../shared/types";

export interface EditorDialogProps {
  isOpen: boolean;
  onClose: () => void;
  provider: ProviderConfig | null;
  onSave: (p: ProviderConfig) => Promise<any>;
}

const SORT_LABELS = {
  none: "预设排序",
  asc: "递增排序",
  desc: "递减排序",
} as const;

function findKeysMatches(value: string, query: string) {
  const trimmed = String(query || "").trim();
  if (!trimmed) return [];
  const hay = String(value || "").toLowerCase();
  const needle = trimmed.toLowerCase();
  const matches: { start: number; end: number }[] = [];
  let from = 0;
  while (true) {
    const at = hay.indexOf(needle, from);
    if (at < 0) break;
    matches.push({ start: at, end: at + needle.length });
    from = at + needle.length;
  }
  return matches;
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
  const [searchMatchIndex, setSearchMatchIndex] = useState(-1);
  const [sortMode, setSortMode] = useState<"none" | "asc" | "desc">("none");
  const [originKeysText, setOriginKeysText] = useState("");
  const [extraBodyStatus, setExtraBodyStatus] = useState<string>("");
  const [extraBodyStatusType, setExtraBodyStatusType] = useState<"ok" | "err">("ok");
  const [error, setError] = useState<string | null>(null);

  const keysTextareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightLayerRef = useRef<HTMLDivElement>(null);
  const highlightInnerRef = useRef<HTMLDivElement>(null);

  const placeKeysHighlight = () => {
    if (typeof window === "undefined") return;
    const layer = highlightLayerRef.current;
    const inner = highlightInnerRef.current;
    const ta = keysTextareaRef.current;
    if (!layer || !inner || !ta || !ta.clientWidth) return;
    const editor = ta.closest(".keys-editor") as HTMLElement | null;
    if (!editor) return;

    const eRect = editor.getBoundingClientRect();
    const eCs = getComputedStyle(editor);
    const tRect = ta.getBoundingClientRect();
    const cs = getComputedStyle(ta);

    layer.style.left = `${tRect.left - eRect.left - (parseFloat(eCs.borderLeftWidth) || 0)}px`;
    layer.style.top = `${tRect.top - eRect.top - (parseFloat(eCs.borderTopWidth) || 0)}px`;
    layer.style.width = `${ta.clientWidth}px`;
    layer.style.height = `${ta.clientHeight}px`;

    inner.style.padding = cs.padding;
    inner.style.font = cs.font;
    inner.style.lineHeight = cs.lineHeight;
    inner.style.letterSpacing = cs.letterSpacing;
    inner.style.whiteSpace = cs.whiteSpace;
    inner.style.overflowWrap = cs.overflowWrap;
    inner.style.wordBreak = cs.wordBreak;
    inner.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
  };

  useEffect(() => {
    if (provider) {
      setProviderType(provider.provider_type || "openai");
      setApiBase(provider.api_base || "");
      setTestPath(provider.test_path || "");
      const k =
        typeof provider.keys === "string"
          ? provider.keys
          : Array.isArray(provider.keys)
            ? (provider.keys as string[]).join("\n")
            : "";
      setKeysText(k);
      setOriginKeysText(k);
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
          ? provider.custom_headers
          : typeof provider.custom_headers === "object" && provider.custom_headers
            ? Object.entries(provider.custom_headers).map(([key, value]) => ({
                key,
                value: String(value),
              }))
            : [],
      );
      setMaxConcurrency(
        provider.max_concurrency != null ? String(provider.max_concurrency) : "",
      );
    } else {
      setProviderType("openai");
      setApiBase("https://api.openai.com");
      setTestPath("/v1/chat/completions");
      setKeysText("");
      setOriginKeysText("");
      setModelsText("gpt-4o\ngpt-4.1\ngpt-4.1-mini");
      setAlias("openai");
      setExtraBody("");
      setCustomHeaders([]);
      setMaxConcurrency("2");
    }
    setSortMode("none");
    setKeysSearch("");
    setSearchMatchIndex(-1);
    setExtraBodyStatus("");
    setError(null);
  }, [provider, isOpen]);

  const handleTypeChange = (type: ProviderType) => {
    setProviderType(type);
    if (!provider) {
      if (type === "google") {
        setApiBase("https://generativelanguage.googleapis.com");
        setTestPath("");
        setAlias("google");
        setModelsText("gemini-2.5-flash\ngemini-2.5-pro");
      } else if (type === "anthropic") {
        setApiBase("https://api.anthropic.com");
        setTestPath("/v1/messages");
        setAlias("anthropic");
        setModelsText("claude-sonnet-4-20250514");
      } else {
        setApiBase("https://api.openai.com");
        setTestPath("/v1/chat/completions");
        setAlias("openai");
        setModelsText("gpt-4o\ngpt-4.1\ngpt-4.1-mini");
      }
    }
  };

  const handleExtraBodyBlur = () => {
    const trimmed = extraBody.trim();
    if (!trimmed) {
      setExtraBodyStatus("");
      return;
    }
    try {
      const parsed = JSON.parse(trimmed);
      setExtraBody(JSON.stringify(parsed, null, 2));
      setExtraBodyStatus("JSON 格式正确");
      setExtraBodyStatusType("ok");
    } catch {
      setExtraBodyStatus("JSON 语法错误");
      setExtraBodyStatusType("err");
    }
  };

  const handleSortKeys = () => {
    let nextMode: "none" | "asc" | "desc" = "none";
    let baseOrigin = originKeysText;
    if (sortMode === "none") {
      baseOrigin = keysText;
      setOriginKeysText(keysText);
      nextMode = "asc";
    } else if (sortMode === "asc") {
      nextMode = "desc";
    } else {
      nextMode = "none";
    }
    setSortMode(nextMode);

    if (nextMode === "none") {
      setKeysText(baseOrigin);
    } else {
      const lines = keysText
        .split("\n")
        .map((k) => k.trim())
        .filter(Boolean);
      const cmp =
        nextMode === "asc"
          ? (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
          : (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);
      setKeysText([...lines].sort(cmp).join("\n"));
    }
  };

  const handleExportKeys = () => {
    const blob = new Blob([keysText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${alias.trim() || providerType}_keys.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Search logic & match indices
  const matches = findKeysMatches(keysText, keysSearch);

  useEffect(() => {
    if (isOpen) {
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(placeKeysHighlight);
      } else {
        placeKeysHighlight();
      }
    }
  }, [isOpen, keysSearch, searchMatchIndex, keysText]);

  const scrollKeyLineToTop = (ta: HTMLTextAreaElement, charOffset: number) => {
    const before = ta.value.slice(0, Math.max(0, charOffset));
    const logicalLineIndex = before.split("\n").length - 1;
    const cs = getComputedStyle(ta);
    const oneLineH = parseFloat(cs.lineHeight) || 20;
    const targetTop = logicalLineIndex * oneLineH;
    const maxScrollTop = Math.max(0, ta.scrollHeight - ta.clientHeight);
    ta.scrollTop = Math.min(targetTop, maxScrollTop);
    placeKeysHighlight();
  };

  const jumpToMatch = (idx: number) => {
    if (!matches.length) {
      setSearchMatchIndex(-1);
      return;
    }
    const targetIdx = (idx + matches.length) % matches.length;
    setSearchMatchIndex(targetIdx);
    const m = matches[targetIdx];
    const ta = keysTextareaRef.current;
    if (ta) {
      scrollKeyLineToTop(ta, m.start);
    }
  };

  const handleSearchNext = () => {
    jumpToMatch(searchMatchIndex + 1);
  };

  const handleAddHeader = () => {
    setCustomHeaders([...customHeaders, { key: "", value: "" }]);
  };

  const handleHeaderChange = (
    index: number,
    field: "key" | "value",
    val: string,
  ) => {
    const next = [...customHeaders];
    next[index] = { ...next[index], [field]: val };
    setCustomHeaders(next);
  };

  const handleRemoveHeader = (index: number) => {
    setCustomHeaders(customHeaders.filter((_, i) => i !== index));
  };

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
      setError("请至少填写一个 API Key");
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

  // Render text highlight elements matching public/style-rwd.css
  const renderHighlightLayer = () => {
    if (!keysSearch.trim() || !matches.length) {
      return (
        <div id="ed-keys-highlight" class="keys-highlight" ref={highlightLayerRef} aria-hidden="true">
          <div class="keys-highlight-inner" ref={highlightInnerRef}>
            {keysText}
          </div>
        </div>
      );
    }
    const nodes: any[] = [];
    let from = 0;
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      if (m.start > from) {
        nodes.push(keysText.slice(from, m.start));
      }
      const isCurrent = i === searchMatchIndex;
      nodes.push(
        <mark key={i} class={isCurrent ? "is-current" : undefined}>
          {keysText.slice(m.start, m.end)}
        </mark>,
      );
      from = m.end;
    }
    if (from < keysText.length) {
      nodes.push(keysText.slice(from));
    }
    if (keysText.endsWith("\n")) {
      nodes.push("\u200b");
    }

    return (
      <div id="ed-keys-highlight" class="keys-highlight" ref={highlightLayerRef} aria-hidden="true">
        <div class="keys-highlight-inner" ref={highlightInnerRef}>
          {nodes}
        </div>
      </div>
    );
  };

  return (
    <Dialog
      id="editor-overlay"
      isOpen={isOpen}
      onClose={onClose}
      title={provider ? "编辑服务商" : "新增服务商"}
      footer={
        <div class="modal-footer-stack">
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
          <Tooltip
            content={
              <>
                OpenAI / Anthropic 需填写「测试路径」；Google 自动补全{" "}
                <code>/v1beta/models/{`{model}`}:generateContent</code>
              </>
            }
          />
        </span>
        <CustomSelect
          id="ed-provider-type"
          value={providerType}
          onChange={(v) => handleTypeChange(v as ProviderType)}
        >
          <option value="openai">openai</option>
          <option value="google">google</option>
          <option value="anthropic">anthropic</option>
        </CustomSelect>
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
          <Tooltip content="小写英文、数字与连字号；留空表示不转发" />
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
          <Tooltip content="一行一个" />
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
              onInput={(e) => {
                setKeysSearch((e.target as HTMLInputElement).value);
                setSearchMatchIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleSearchNext();
                }
              }}
            />
            {keysSearch.trim() && (
              <span id="ed-keys-search-count" class="keys-search-count">
                {matches.length > 0
                  ? `${searchMatchIndex >= 0 ? searchMatchIndex + 1 : 0} / ${matches.length}`
                  : "0 个匹配"}
              </span>
            )}
            <button
              id="ed-keys-search-next"
              class={`keys-search-next ${matches.length > 0 ? "is-active" : ""}`}
              type="button"
              aria-label="下一个匹配"
              title="下一个匹配"
              disabled={matches.length === 0}
              onClick={handleSearchNext}
            >
              {SEARCH_NEXT_SVG}
            </button>
          </div>
          <button
            id="ed-sort-keys-btn"
            class="btn btn-secondary btn-xs"
            type="button"
            onClick={handleSortKeys}
          >
            {SORT_LABELS[sortMode]}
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
        <LinedTextarea
          id="ed-keys"
          textareaRef={keysTextareaRef}
          highlight={renderHighlightLayer()}
          editorClassName="modal-editor-box keys-editor"
          className="font-mono"
          placeholder={"sk-xxxxxxxxxxxxxxxx\nsk-yyyyyyyyyyyyyyyy"}
          ariaRequired={true}
          value={keysText}
          onInput={(e: any) => {
            setKeysText((e.target as HTMLTextAreaElement).value);
            if (typeof requestAnimationFrame === "function") {
              requestAnimationFrame(placeKeysHighlight);
            } else {
              placeKeysHighlight();
            }
          }}
          onScroll={placeKeysHighlight}
        />
      </div>

      <label class="field">
        <span class="field-label">
          <span class="field-label-title">
            模型<span class="field-required" aria-hidden="true">*</span>
          </span>
          <Tooltip content="一行一个或逗号分隔，保存时会自动转为一行一个" />
        </span>
        <LinedTextarea
          id="ed-models"
          editorClassName="lined-editor--wrap modal-editor-box"
          className="font-mono"
          placeholder={"gpt-4o\ngpt-4.1\ngpt-4.1-mini"}
          ariaRequired={true}
          value={modelsText}
          onInput={(e: any) => setModelsText((e.target as HTMLTextAreaElement).value)}
        />
      </label>

      <label class="field">
        <span class="field-label">
          额外请求体
          <Tooltip content="选填，键直接覆盖请求体同名键" />
          {extraBodyStatus && (
            <span
              id="ed-extra-body-status"
              class={`json-status ${extraBodyStatusType === "err" ? "json-status--error" : "json-status--ok"}`}
            >
              {extraBodyStatus}
            </span>
          )}
        </span>
        <LinedTextarea
          id="ed-extra-body"
          editorClassName="lined-editor--wrap modal-editor-box modal-editor-box--sm"
          className="font-mono"
          placeholder='{"temperature": 0.7, "enable_thinking": true}'
          value={extraBody}
          onInput={(e: any) => setExtraBody((e.target as HTMLTextAreaElement).value)}
          onBlur={handleExtraBodyBlur}
        />
      </label>

      <div class="field">
        <span class="field-label">
          请求头
          <Tooltip content="选填，附加的请求头" />
        </span>
        <div id="ed-headers-container" class="custom-headers-container">
          {customHeaders.map((header, idx) => (
            <div key={idx} class="custom-header-row">
              <input
                type="text"
                class="input-text font-mono"
                placeholder="X-Custom-Auth"
                aria-label="请求头名称"
                data-header-key=""
                value={header.key}
                onInput={(e) =>
                  handleHeaderChange(
                    idx,
                    "key",
                    (e.target as HTMLInputElement).value,
                  )
                }
              />
              <input
                type="text"
                class="input-text font-mono"
                placeholder="Header Value"
                aria-label="请求头值"
                data-header-value=""
                value={header.value}
                onInput={(e) =>
                  handleHeaderChange(
                    idx,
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
                onClick={() => handleRemoveHeader(idx)}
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
          <Tooltip content="选填，正整数，覆盖全局预设值（脚本默认: 2）" />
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
