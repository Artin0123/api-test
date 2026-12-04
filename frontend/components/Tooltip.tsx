import { useRef } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { INFO_ICON_SVG } from "./Icons";

export interface TooltipProps {
  content: ComponentChildren;
  children?: ComponentChildren;
  className?: string;
}

export function Tooltip({ content, children, className = "" }: TooltipProps) {
  const iconRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLSpanElement | null>(null);

  const positionTooltip = () => {
    const icon = iconRef.current;
    const tip = tipRef.current;
    if (!icon || !tip || typeof window === "undefined") return;

    // Reset styles to measure clean bounding box
    tip.style.left = "";
    tip.style.right = "";
    tip.style.top = "";
    tip.style.bottom = "";
    tip.style.marginTop = "";

    const rect = icon.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 12;
    const tipW = tipRect.width || 210;
    const tipH = tipRect.height || 80;

    const body = icon.closest(".modal-body") as HTMLElement | null;
    const container = (
      body ||
      icon.closest(".modal-panel") ||
      icon.closest("dialog.native-dialog") ||
      icon.closest(".proxy-toolbar")
    ) as HTMLElement | null;
    const hBounds = container
      ? container.getBoundingClientRect()
      : { left: 0, right: window.innerWidth };

    const minX = Math.max(hBounds.left, 0) + margin;
    const maxX = Math.min(hBounds.right, window.innerWidth) - margin;

    let left = rect.left + rect.width / 2 - tipW / 2;
    if (left + tipW > maxX) left = maxX - tipW;
    if (left < minX) left = minX;

    const offsetLeft = Math.round(left - rect.left);
    tip.style.left = `${offsetLeft}px`;
    tip.style.right = "auto";

    const vBounds = body
      ? body.getBoundingClientRect()
      : { top: 0, bottom: window.innerHeight };
    const maxY = Math.min(vBounds.bottom, window.innerHeight) - margin;

    if (rect.bottom + 6 + tipH > maxY && rect.top - 6 - tipH >= 0) {
      tip.style.top = "auto";
      tip.style.bottom = "calc(100% + 6px)";
      tip.style.marginTop = "0";
    } else {
      tip.style.top = "100%";
      tip.style.bottom = "auto";
      tip.style.marginTop = "0.4rem";
    }
  };

  return (
    <span
      ref={iconRef}
      class={`info-icon ${className}`}
      tabIndex={0}
      role="button"
      aria-label="Info"
      onMouseEnter={positionTooltip}
      onFocus={positionTooltip}
    >
      {children || INFO_ICON_SVG}
      <span ref={tipRef} class="info-tooltip" role="tooltip">
        {content}
      </span>
    </span>
  );
}
