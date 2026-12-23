import { useEffect, useId, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";

// Meny e vogël veprimesh. Përdor popover-in e shfletuesit, që të mos pritet
// nga tabelat me rrëshqitje dhe të mbyllet vetë me Esc ose klikim jashtë.
export default function ActionMenu({
  label,
  items,
  trigger,
  className = "icon-button",
}) {
  const id = useId();
  const button = useRef(null);
  const menu = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event) => {
      if (!menu.current?.contains(event.target)) menu.current?.hidePopover();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);
  function place(event) {
    if (event.newState !== "open") return;
    const box = button.current.getBoundingClientRect();
    const below = window.innerHeight - box.bottom;
    const up = below < 240 && box.top > below;
    const style = menu.current.style;
    style.top = up ? "auto" : `${box.bottom + 6}px`;
    style.bottom = up ? `${window.innerHeight - box.top + 6}px` : "auto";
    style.right = `${Math.max(8, Math.min(window.innerWidth - box.right, window.innerWidth - 248))}px`;
  }
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        title={label}
        aria-label={label}
        popoverTarget={id}
      >
        {trigger ?? <MoreHorizontal size={18} aria-hidden="true" />}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="group"
        aria-label={label}
        className="action-menu"
        onBeforeToggle={place}
        onToggle={(event) => setOpen(event.newState === "open")}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {items.filter(Boolean).map((item) => (
          <button
            key={item.key ?? item.label}
            type="button"
            className={item.danger ? "menu-danger" : ""}
            onClick={() => {
              menu.current?.hidePopover();
              item.run();
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}
