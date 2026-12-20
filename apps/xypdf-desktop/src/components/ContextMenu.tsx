import type { LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";
import { cn } from "./ui";

export type MenuItem = { label: string; icon?: LucideIcon; onSelect: () => void; disabled?: boolean; danger?: boolean } | "separator";

type MenuState = { x: number; y: number; items: MenuItem[] } | null;

const useMenu = create<{ menu: MenuState }>()(() => ({ menu: null }));

/** Opens the app's own context menu at the pointer (the webview's own menu is turned off). */
export function openContextMenu(e: { clientX: number; clientY: number; preventDefault: () => void; stopPropagation: () => void }, items: MenuItem[]) {
  e.preventDefault();
  e.stopPropagation();
  useMenu.setState({ menu: { x: e.clientX, y: e.clientY, items } });
}

const close = () => useMenu.setState({ menu: null });

/** The open context menu; kept inside the window, closed by a click elsewhere, Escape or scrolling. */
export function ContextMenuHost() {
  const menu = useMenu((s) => s.menu);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!menu || !box.current) return;
    const { width, height } = box.current.getBoundingClientRect();
    setPos({ x: Math.min(menu.x, window.innerWidth - width - 4), y: Math.min(menu.y, window.innerHeight - height - 4) });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("blur", close);
    window.addEventListener("wheel", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("blur", close);
      window.removeEventListener("wheel", close);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  if (!menu) return null;
  return (
    <div className="fixed inset-0 z-50" onMouseDown={close} onContextMenu={(e) => (e.preventDefault(), close())}>
      <div
        ref={box}
        role="menu"
        className="absolute min-w-[220px] rounded-lg border border-line bg-surface py-1 text-sm shadow-xl"
        style={{ left: pos.x, top: pos.y }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {menu.items.map((item, i) =>
          item === "separator" ? (
            <div key={`sep-${i}`} className="my-1 h-px bg-line" />
          ) : (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              className={cn(
                "flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-brand-soft disabled:pointer-events-none disabled:opacity-40",
                item.danger && "text-danger",
              )}
              onClick={() => {
                close();
                item.onSelect();
              }}
            >
              {item.icon ? <item.icon size={15} className="shrink-0" /> : <span className="w-[15px]" />}
              {item.label}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
