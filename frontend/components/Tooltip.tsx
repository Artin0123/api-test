import { useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { INFO_ICON_SVG } from "./Icons";

export interface TooltipProps {
  content: ComponentChildren;
  children?: ComponentChildren;
  className?: string;
}

export function Tooltip({ content, children, className = "" }: TooltipProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <span
      class={`info-icon ${className}`}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={() => setIsOpen(false)}
      tabIndex={0}
      role="button"
      aria-label="Info"
    >
      {children || INFO_ICON_SVG}
      <span
        class={`info-tooltip ${isOpen ? "is-open" : ""}`}
        role="tooltip"
      >
        {content}
      </span>
    </span>
  );
}
