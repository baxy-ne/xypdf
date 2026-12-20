import { X } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { answer, useDialog } from "@/lib/dialogs";
import { Button, cn, IconButton } from "./ui";

/** A centred dialog over a dimmed window. Escape and a click outside close it. */
export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/30 p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn("flex max-h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl", wide ? "max-w-2xl" : "max-w-md")}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <IconButton label="Schließen" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-panel px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Shows the question of `ask()`. */
export function DialogHost() {
  const request = useDialog((s) => s.request);
  if (!request) return null;
  return (
    <Modal
      title={request.title}
      onClose={() => answer(null)}
      footer={request.buttons.map((b) => (
        <Button
          key={b.id}
          variant={b.primary ? "primary" : "secondary"}
          className={cn(b.danger && "text-danger")}
          autoFocus={b.primary}
          onClick={() => answer(b.id)}
        >
          {b.label}
        </Button>
      ))}
    >
      <p className="text-sm leading-relaxed">{request.message}</p>
    </Modal>
  );
}
