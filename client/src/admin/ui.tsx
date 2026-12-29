import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * In-page feedback for the admin panel: toasts for short messages and a
 * confirm dialog, replacing the browser's alert() / confirm() boxes.
 */

/** "Asha Menon" → "AM", for the round name badges. */
export const initials = (name: string) =>
  name.split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => w[0]!.toUpperCase()).join("") || "?";

type ToastKind = "ok" | "error" | "info";
type Toast = { id: number; kind: ToastKind; text: string };

type ConfirmOptions = {
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

type Ctx = {
  toast: (text: string, kind?: ToastKind) => void;
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
};

const UiContext = createContext<Ctx | null>(null);

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const nextId = useRef(1);

  const toast = useCallback((text: string, kind: ToastKind = "ok") => {
    const id = nextId.current++;
    setToasts(t => [...t, { id, kind, text }]);
    // Errors stay a little longer so they can be read.
    window.setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), kind === "error" ? 7000 : 3500);
  }, []);

  const confirm = useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>(resolve => setDialog({ ...opts, resolve })),
    []
  );

  const close = (ok: boolean) => {
    dialog?.resolve(ok);
    setDialog(null);
  };

  return (
    <UiContext.Provider value={{ toast, confirm }}>
      {children}
      <div className="adm-toasts" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`adm-toast t-${t.kind}`} role={t.kind === "error" ? "alert" : "status"}>
            {t.text}
            <button type="button" aria-label="Dismiss" onClick={() => setToasts(x => x.filter(y => y.id !== t.id))}>
              ×
            </button>
          </div>
        ))}
      </div>
      {dialog && <ConfirmDialog {...dialog} onClose={close} />}
    </UiContext.Provider>
  );
}

function ConfirmDialog({
  title,
  body,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger,
  onClose,
}: ConfirmOptions & { onClose: (ok: boolean) => void }) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="adm-dialog-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose(false)}>
      <div className="adm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="adm-dialog-title">
        <h2 id="adm-dialog-title">{title}</h2>
        {body && <div className="adm-dialog-body">{body}</div>}
        <div className="adm-dialog-actions">
          <button type="button" className="adm-btn adm-btn-ghost" onClick={() => onClose(false)}>
            {cancelLabel}
          </button>
          <button
            ref={okRef}
            type="button"
            className={`adm-btn${danger ? " adm-btn-danger" : ""}`}
            onClick={() => onClose(true)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function useUi(): Ctx {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error("useUi must be used inside <UiProvider>");
  return ctx;
}
