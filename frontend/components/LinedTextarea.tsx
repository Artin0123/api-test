import { useRef, useEffect, useState } from "preact/hooks";

export interface LinedTextareaProps {
  id?: string;
  value: string;
  onInput: (e: any) => void;
  onBlur?: (e: any) => void;
  onScroll?: (e: any) => void;
  placeholder?: string;
  className?: string;
  editorClassName?: string;
  spellcheck?: boolean;
  required?: boolean;
  ariaRequired?: boolean;
  textareaRef?: any;
  highlight?: any;
}


let _mirror: HTMLDivElement | null = null;
function getMirror(): HTMLDivElement | null {
  if (
    !_mirror &&
    typeof document !== "undefined" &&
    document.body &&
    typeof document.body.appendChild === "function"
  ) {
    _mirror = document.createElement("div");
    _mirror.style.cssText =
      "position:fixed;visibility:hidden;pointer-events:none;top:0;left:0;" +
      "box-sizing:content-box;padding:0;margin:0;border:none;";
    document.body.appendChild(_mirror);
  }
  return _mirror;
}


function measureVisualLines(textarea: HTMLTextAreaElement, logicalLines: string[]): number[] {
  if (textarea.clientWidth <= 0) return logicalLines.map(() => 1);
  const mirror = getMirror();
  if (!mirror) return logicalLines.map(() => 1);
  const cs = getComputedStyle(textarea);
  mirror.style.fontFamily = cs.fontFamily;
  mirror.style.fontSize = cs.fontSize;
  mirror.style.fontWeight = cs.fontWeight;
  mirror.style.lineHeight = cs.lineHeight;
  mirror.style.letterSpacing = cs.letterSpacing;
  mirror.style.whiteSpace = cs.whiteSpace;
  mirror.style.overflowWrap = cs.overflowWrap;
  mirror.style.wordBreak = cs.wordBreak;

  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const avail = Math.max(1, textarea.clientWidth - padL - padR);
  mirror.style.width = avail + "px";
  mirror.textContent = "X";
  const oneLineH = mirror.scrollHeight;
  if (oneLineH <= 0) return logicalLines.map(() => 1);

  return logicalLines.map((line) => {
    mirror.textContent = line || "\u00A0";
    return Math.max(1, Math.round(mirror.scrollHeight / oneLineH));
  });
}

export function LinedTextarea({
  id,
  value,
  onInput,
  onBlur,
  onScroll,
  placeholder,
  className = "",
  editorClassName = "",
  spellcheck = false,
  required = false,
  ariaRequired = false,
  textareaRef: externalRef,
  highlight,
}: LinedTextareaProps) {
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = externalRef || internalRef;
  const numsRef = useRef<HTMLDivElement>(null);
  const [visualItems, setVisualItems] = useState<(number | null)[]>([1]);
  const valueRef = useRef(value);
  valueRef.current = value;

  const syncVisualLines = () => {
    const ta = textareaRef.current;
    const currentVal = ta?.value ?? valueRef.current ?? "";
    const logical = currentVal.split("\n");
    const counts = ta ? measureVisualLines(ta, logical) : logical.map(() => 1);
    const items: (number | null)[] = [];
    let num = 1;
    for (const vc of counts) {
      items.push(num);
      for (let i = 1; i < vc; i++) {
        items.push(null);
      }
      num++;
    }
    setVisualItems(items.length > 0 ? items : [1]);
  };

  const syncScroll = () => {
    const ta = textareaRef.current;
    const nums = numsRef.current;
    if (!ta || !nums) return;
    const taMax = ta.scrollHeight - ta.clientHeight;
    if (taMax <= 0) {
      nums.scrollTop = 0;
      return;
    }
    const ratio = ta.scrollTop / taMax;
    const numsMax = nums.scrollHeight - nums.clientHeight;
    nums.scrollTop = ratio * Math.max(0, numsMax);
  };

  useEffect(() => {
    syncVisualLines();
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(syncScroll);
    } else {
      syncScroll();
    }
  }, [value]);


  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      syncVisualLines();
      syncScroll();
    });
    observer.observe(ta);
    return () => observer.disconnect();
  }, []);

  return (
    <div class={`lined-editor ${editorClassName}`}>
      <div ref={numsRef} class="line-nums" aria-hidden="true">
        {visualItems.map((item, idx) => (
          <span key={idx}>{item !== null ? item : ""}</span>
        ))}
      </div>
      {highlight}
      <textarea

        ref={textareaRef}
        id={id}
        class={`input-textarea lined-textarea ${className}`}
        value={value}
        onInput={(e) => {
          onInput(e);
          syncVisualLines();
        }}
        onBlur={onBlur}
        onScroll={(e) => {
          syncScroll();
          if (onScroll) onScroll(e);
        }}
        placeholder={placeholder}
        spellcheck={spellcheck}
        required={required}
        aria-required={ariaRequired ? "true" : undefined}
      />
    </div>
  );
}
