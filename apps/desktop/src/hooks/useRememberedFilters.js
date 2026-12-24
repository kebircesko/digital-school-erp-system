import { useEffect } from "react";

// Filtrat e listës mbahen mend (sessionStorage) vetëm për shigjetën "Kthehu".
// Hapja nga menuja e nis listën të pastër (forgetFilters). Kur faqja hapet me filtër të caktuar
// (p.sh. nga Dashboard), filtrat e ruajtur injorohen.
export function rememberedFilters(key, enabled) {
  if (!enabled) return {};
  try {
    return JSON.parse(sessionStorage.getItem(`filters:${key}`)) ?? {};
  } catch {
    return {};
  }
}

export function forgetFilters(page) {
  const keys = page === "invoices" ? ["invoices", "payments"] : [page];
  for (const key of keys) sessionStorage.removeItem(`filters:${key}`);
}

export function useRememberFilters(key, values) {
  const serialized = JSON.stringify(values);
  useEffect(() => {
    sessionStorage.setItem(`filters:${key}`, serialized);
  }, [key, serialized]);
}
