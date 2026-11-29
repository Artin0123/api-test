import { useRef, useEffect } from "preact/hooks";

export interface LinedTextareaProps {
  id?: string;
  value: string;
  onInput: (e: any) => void;
  onBlur?: (e: any) => void;
  placeholder?: string;
  className?: string;
  editorClassName?: string;
  spellcheck?: boolean;
  required?: boolean;
  ariaRequired?: boolean;
}

export function LinedTextarea({
  id,
  value,
  onInput,
  onBlur,
  placeholder,
  className = "",
  editorClassName = "",
  spellcheck = false,
  required = false,
  ariaRequired = false,
}: LinedTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const numsRef = useRef<HTMLDivElement>(null);

  const lines = (value || "").split("\n");
  const lineCount = Math.max(1, lines.length);

  const syncScroll = () => {
    if (textareaRef.current && numsRef.current) {
      numsRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  useEffect(() => {
    syncScroll();
  }, [value]);

  return (
    <div class={`lined-editor ${editorClassName}`}>
      <div ref={numsRef} class="line-nums" aria-hidden="true">
        {Array.from({ length: lineCount }).map((_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <textarea
        ref={textareaRef}
        id={id}
        class={`input-textarea lined-textarea ${className}`}
        value={value}
        onInput={onInput}
        onBlur={onBlur}
        onScroll={syncScroll}
        placeholder={placeholder}
        spellcheck={spellcheck}
        required={required}
        aria-required={ariaRequired ? "true" : undefined}
      />
    </div>
  );
}
