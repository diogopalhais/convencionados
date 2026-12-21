import { useCallback, useEffect, useState } from "react";

const TOAST_MS = 3000;

/** Uma mensagem curta de cada vez. O `id` reinicia o tempo quando a mesma mensagem se repete. */
export function useToast() {
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const flash = useCallback(
    (text: string) => setToast((t) => ({ id: (t?.id ?? 0) + 1, text })),
    [],
  );
  const dismiss = useCallback(() => setToast(null), []);
  return { toast, flash, dismiss };
}

/** Fixo no ecrã, para não empurrar o conteúdo. O tempo para com o ponteiro em cima ou o separador oculto. */
export function Toast({
  toast,
  onDismiss,
}: {
  toast: { id: number; text: string } | null;
  onDismiss: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  useEffect(() => {
    const onChange = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  useEffect(() => {
    if (!toast) {
      setHovered(false);
      return;
    }
    if (hovered || hidden) return;
    const t = window.setTimeout(onDismiss, TOAST_MS);
    return () => window.clearTimeout(t);
  }, [toast, hovered, hidden, onDismiss]);
  return (
    <div className="toast-region" role="status">
      {toast && (
        <span
          key={toast.id}
          className="toast"
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
        >
          {toast.text}
        </span>
      )}
    </div>
  );
}
