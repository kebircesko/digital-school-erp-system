import { useEffect, useRef } from "react";

function typing(target) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

// Shkurtore me një tast (p.sh. "n" = i ri). Nuk vepron kur shkruhet në fushë
// ose kur është hapur një dialog.
export function useShortcut(key, action, enabled = true) {
  const actionRef = useRef(action);
  actionRef.current = action;
  useEffect(() => {
    if (!enabled) return;
    const handler = (event) => {
      if (
        event.key.toLowerCase() !== key ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        typing(event.target) ||
        document.querySelector('[role="dialog"]')
      )
        return;
      event.preventDefault();
      actionRef.current();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [key, enabled]);
}
