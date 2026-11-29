import { useState, useRef, useEffect } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { INFO_ICON_SVG } from "./Icons";

export interface TooltipProps {
  content: ComponentChildren;
  children?: ComponentChildren;
  className?: string;
}

export function Tooltip({ content, children, className = "" }: TooltipProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number } | null>(null);
  const iconRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLSpanElement | null>(null);

  const updatePosition = () => {
    const icon = iconRef.current;
    const tip = tipRef.current;
    if (!icon || !tip) return;

    const rect = icon.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    const margin = 12;
    const gap = 6;
    const tipW = tipRect.width || tip.offsetWidth || 210;
    const tipH = tipRect.height || tip.offsetHeight || 120;

    const body = icon.closest(".modal-body") as HTMLElement | null;
    const modalPanel = icon.closest(".modal-panel") as HTMLElement | null;
    const toolbar = !body && !modalPanel ? (icon.closest(".proxy-toolbar") as HTMLElement | null) : null;

    const hBounds = body
      ? body.getBoundingClientRect()
      : modalPanel
        ? modalPanel.getBoundingClientRect()
        : toolbar
          ? toolbar.getBoundingClientRect()
          : { left: 0, right: window.innerWidth };

    const vBounds = body
      ? body.getBoundingClientRect()
      : modalPanel
        ? modalPanel.getBoundingClientRect()
        : { top: 0, bottom: window.innerHeight };

    const minX = Math.max(hBounds.left, 0) + margin;
    const contentRight = body
      ? Math.min(hBounds.right, hBounds.left + body.clientLeft + body.clientWidth)
      : hBounds.right;
    const maxX = Math.min(contentRight, window.innerWidth) - margin;
    const minY = Math.max(vBounds.top, 0) + margin;
    const maxY = Math.min(vBounds.bottom, window.innerHeight) - margin;

    let left = rect.left + rect.width / 2 - tipW / 2;
    if (left + tipW > maxX) left = maxX - tipW;
    if (left < minX) left = minX;

    let top = rect.bottom + gap;
    if (top + tipH > maxY) {
      const aboveTop = rect.top - gap - tipH;
      top = aboveTop >= minY ? aboveTop : Math.max(minY, maxY - tipH);
    }
    if (top < minY) top = minY;

    setCoords({ left: Math.round(left), top: Math.round(top) });
  };

  useEffect(() => {
    if (isOpen) {
      updatePosition();
      const onResizeOrScroll = () => {
        updatePosition();
      };
      window.addEventListener("resize", onResizeOrScroll);
      window.addEventListener("scroll", onResizeOrScroll, true);
      return () => {
        window.removeEventListener("resize", onResizeOrScroll);
        window.removeEventListener("scroll", onResizeOrScroll, true);
      };
    } else {
      setCoords(null);
    }
  }, [isOpen]);

  const handleOpen = () => {
    setIsOpen(true);
  };

  const handleClose = () => {
    setIsOpen(false);
  };

  return (
    <span
      ref={iconRef}
      class={`info-icon ${className}`}
      onMouseEnter={handleOpen}
      onMouseLeave={handleClose}
      onFocus={handleOpen}
      onBlur={handleClose}
      tabIndex={0}
      role="button"
      aria-label="Info"
    >
      {children || INFO_ICON_SVG}
      <span
        ref={tipRef}
        class={`info-tooltip ${coords ? "info-tooltip--portal" : ""} ${isOpen ? "is-open" : ""}`}
        role="tooltip"
        style={coords ? { left: `${coords.left}px`, top: `${coords.top}px` } : undefined}
      >
        {content}
      </span>
    </span>
  );
}
