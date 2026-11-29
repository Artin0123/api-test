import { useRef, useEffect } from "preact/hooks";
import type { ComponentChildren } from "preact";

export interface DialogProps {
  id?: string;
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ComponentChildren;
  footer?: ComponentChildren;
  className?: string;
}

export function Dialog({
  id,
  isOpen,
  onClose,
  title,
  children,
  footer,
  className = "",
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Fallback if already open
        }
      }
    } else {
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isOpen]);

  const handleCancel = (e: Event) => {
    e.preventDefault();
    onClose();
  };

  const handleBackdropClick = (e: MouseEvent) => {
    const dialog = dialogRef.current;
    if (dialog && e.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      const isInDialog =
        rect.top <= e.clientY &&
        e.clientY <= rect.top + rect.height &&
        rect.left <= e.clientX &&
        e.clientX <= rect.left + rect.width;
      if (!isInDialog) {
        onClose();
      }
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id={id}
      class={`native-dialog modal-panel ${className}`}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div class="modal-header">
        <h3 id={id ? `${id}-title` : undefined}>{title}</h3>
        <button
          type="button"
          class="btn-ghost btn-sm"
          onClick={onClose}
          aria-label="Close"
        >
          关闭
        </button>
      </div>
      <div class="modal-body">{children}</div>
      {footer && <div class="modal-footer">{footer}</div>}
    </dialog>
  );
}
