import { useEffect } from "react";

// Filtrat e listës mbahen mend gjatë sesionit (sessionStorage), që kthimi te
// faqja të mos e nisë punën nga e para. Kur faqja hapet me filtër të caktuar
// (p.sh. nga Dashboard), filtrat e ruajtur injorohen.
export function rememberedFilters(key, enabled) {
  if (!enabled) return {};
  try {
    return JSON.parse(sessionStorage.getItem(`filters:${key}`)) ?? {};
  } catch {
    return {};
  }
}

export function useRememberFilters(key, values) {
  const serialized = JSON.stringify(values);
  useEffect(() => {
    sessionStorage.setItem(`filters:${key}`, serialized);
  }, [key, serialized]);
}
