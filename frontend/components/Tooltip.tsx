import { useState } from "preact/hooks";
import type { ComponentChildren } from "preact";

export interface TooltipProps {
  content: ComponentChildren;
  children: ComponentChildren;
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
      {children || "?"}
      <span
        class={`info-tooltip ${isOpen ? "is-open" : ""}`}
        role="tooltip"
        popover="auto"
      >
        {content}
      </span>
    </span>
  );
}
