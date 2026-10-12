import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Modal dialog. Escape and the scrim close it unless dismissable is false (while a transaction runs).
 * Focus moves into the dialog on open and returns to the opener on close.
 */
export function Dialog({
  open,
  title,
  onClose,
  dismissable = true,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  dismissable?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    const first = panelRef.current?.querySelector<HTMLElement>("button, [href], input");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissable) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener.current instanceof HTMLElement) opener.current.focus();
    };
  }, [open, dismissable, onClose]);

  if (!open) return null;
  return (
    <div
      className="dialog-scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissable) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} style={{ fontSize: 28 }}>
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
