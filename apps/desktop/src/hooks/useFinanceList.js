import { useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import { useSchoolUpdates } from "./useSchoolUpdates";
import { rememberedFilters, useRememberFilters } from "./useRememberedFilters";
const NEWEST = { key: "createdAt", direction: "desc" };
const LAST_PAID = { key: "lastPaidAt", direction: "desc" };
// Te faturat me pagesë del i pari ai që ka paguar i fundit.
const hasPayments = (status) => ["PAID", "PARTIAL"].includes(status);
const defaultSort = (status) => (hasPayments(status) ? LAST_PAID : NEWEST);
// Lista me kërkim, filtra, renditje dhe faqe, e përbashkët për faturat dhe pagesat.
export function useFinanceList(kind, initialSearch, sortKeys, initialStatus) {
  const updates = useSchoolUpdates();
  const [saved] = useState(() =>
    rememberedFilters(kind, !initialSearch && !initialStatus),
  );
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
    [page, setPage] = useState(1),
    [filters, setFilters] = useState({
      search: saved.search ?? initialSearch ?? "",
      period: saved.period ?? "",
      status: saved.status ?? initialStatus ?? "",
      method: saved.method ?? "",
    }),
    [sort, setSort] = useState(
      sortKeys.includes(saved.sort?.key) &&
        !(hasPayments(saved.status) && saved.sort.key === NEWEST.key)
        ? saved.sort
        : defaultSort(saved.status ?? initialStatus),
    );
  useRememberFilters(kind, {
    ...filters,
    // Kërkimi i ardhur nga Ctrl+K vlen vetëm për atë hapje.
    search: filters.search === initialSearch ? "" : filters.search,
    sort,
  });
  const query = new URLSearchParams({
    page: String(page),
    sort: `${sort.key}:${sort.direction}`,
    ...Object.fromEntries(
      Object.entries(filters)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value),
    ),
  }).toString();
  const typed = useRef(filters.search);
  useEffect(() => {
    const controller = new AbortController();
    const delay = typed.current === filters.search ? 0 : 250;
    typed.current = filters.search;
    const timer = setTimeout(() => {
      api(`/${kind}?${query}`, { signal: controller.signal })
        .then((result) => {
          if (controller.signal.aborted) return;
          setError("");
          // Pas anulimit faqja e fundit mund të mos ekzistojë më.
          if (page > result.pages) setPage(result.pages);
          else setData(result);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        });
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, query, page, filters.search, revision, updates]);
  return {
    data,
    error,
    setError,
    page,
    setPage,
    filters,
    sort,
    setFilter(key, value) {
      setFilters((previous) => ({ ...previous, [key]: value }));
      setPage(1);
    },
    clearFilters() {
      setFilters({ search: "", period: "", status: "", method: "" });
      if (sort.key === LAST_PAID.key) setSort(NEWEST);
      setPage(1);
    },
    setStatus(status) {
      setFilters((previous) => ({ ...previous, status }));
      setSort(defaultSort(status));
      setPage(1);
    },
    sortBy(key) {
      setSort((previous) => ({
        key,
        direction:
          previous.key === key && previous.direction === "asc" ? "desc" : "asc",
      }));
      setPage(1);
    },
    setSort(value) {
      const [key, direction] = value.split(":");
      setSort({ key, direction });
      setPage(1);
    },
    // Rreshtat e vjetër hiqen kur ndërron forma e tabelës.
    clear: () => setData(null),
    reload: () => setRevision((value) => value + 1),
  };
}
