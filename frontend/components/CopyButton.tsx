import { useState, useRef } from "preact/hooks";
import { COPY_SVG, CHECK_ICON_SVG } from "./Icons";
import { copyText } from "../../shared/utils";

export interface CopyButtonProps {
  id?: string;
  value: string;
  title?: string;
  className?: string;
  variant?: "default" | "input";
  disabled?: boolean;
  onCopied?: () => void;
}

export function CopyButton({
  id,
  value,
  title = "复制",
  className = "",
  variant = "default",
  disabled = false,
  onCopied,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<any>(null);

  const handleClick = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (disabled || !value) return;
    copyText(value);
    setCopied(true);
    if (onCopied) onCopied();
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setCopied(false);
    }, 1500);
  };

  const baseClass =
    variant === "input"
      ? "btn btn-ghost btn-icon copy-btn proxy-url-copy no-shrink"
      : "btn btn-ghost btn-xs btn-icon copy-btn";

  const fullClass = className ? `${baseClass} ${className}` : baseClass;

  return (
    <button
      id={id}
      type="button"
      class={`${fullClass} ${copied ? "copied" : ""}`}
      title={copied ? "已复制" : title}
      aria-label={copied ? "已复制" : title}
      disabled={disabled}
      onClick={handleClick}
      data-copy-val={value}
      style={{ flexShrink: 0, boxSizing: "border-box" }}
    >
      {copied ? CHECK_ICON_SVG : COPY_SVG}
    </button>
  );
}

