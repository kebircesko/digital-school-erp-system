import { useEffect, useRef } from "react";

export function usePaymentFocus(key) {
  const ref = useRef(null);
  useEffect(() => {
    const field = ref.current;
    if (!key || !field) return;
    field.focus({ preventScroll: true });
    (field.closest("label") ?? field).scrollIntoView({
      block: "center",
      behavior: "instant",
    });
  }, [key]);
  return ref;
}
