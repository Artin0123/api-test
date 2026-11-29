import { useState } from "preact/hooks";
import { COPY_SVG, CHECK_ICON_SVG } from "./Icons";
import { copyText } from "../../shared/utils";

export interface CopyButtonProps {
  id?: string;
  value: string;
  title?: string;
  className?: string;
  disabled?: boolean;
  onCopied?: () => void;
}

export function CopyButton({
  id,
  value,
  title = "复制",
  className = "btn btn-ghost btn-xs btn-icon copy-btn",
  disabled = false,
  onCopied,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleClick = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (disabled || !value) return;
    copyText(value);
    setCopied(true);
    if (onCopied) onCopied();
    setTimeout(() => {
      setCopied(false);
    }, 1500);
  };

  return (
    <button
      id={id}
      type="button"
      class={`${className} ${copied ? "copied" : ""}`}
      title={copied ? "已复制" : title}
      aria-label={copied ? "已复制" : title}
      disabled={disabled || copied}
      onClick={handleClick}
      data-copy-val={value}
    >
      {copied ? CHECK_ICON_SVG : COPY_SVG}
    </button>
  );
}

