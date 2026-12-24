import { useEffect, useRef, useState } from "react";
import { api } from "../services/api";
import { useSchoolUpdates } from "./useSchoolUpdates";
import { rememberedFilters, useRememberFilters } from "./useRememberedFilters";
const NEWEST = { key: "createdAt", direction: "desc" };
const LAST_PAID = { key: "lastPaidAt", direction: "desc" };
// Te faturat me pagesë del i pari ai që ka paguar i fundit.
const hasPayments = (status) => ["PAID", "PARTIAL"].includes(status);
// Kërkimi te faturat i rreshton muajt e nxënësit nga më i vjetri.
const BY_STUDENT = { key: "studentName", direction: "asc" };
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
      periodFrom: saved.periodFrom ?? "",
      periodTo: saved.periodTo ?? "",
      status: saved.status ?? initialStatus ?? "",
      method: saved.method ?? "",
    }),
    [sort, setSort] = useState(
      sortKeys.includes(saved.sort?.key) &&
        !(hasPayments(saved.status) && saved.sort.key === NEWEST.key)
        ? saved.sort
        : defaultSort(saved.status ?? initialStatus),
    );
  // Muaji dhe renditja para kërkimit; kthehen kur fshihet kërkimi.
  const [beforeSearch, setBeforeSearch] = useState(null);
  const invoices = kind === "invoices";
  const searching = invoices && Boolean(filters.search.trim());
  const { periodFrom, periodTo } = filters;
  const hasMonths = Boolean(periodFrom || periodTo);
  // Kur shihen disa muaj, "Papaguar" është krejt borxhi, edhe pagesat e pjesshme.
  const wholeDebt =
    searching || (invoices && hasMonths && periodFrom !== periodTo);
  useRememberFilters(kind, {
    ...filters,
    ...(beforeSearch && !hasMonths ? beforeSearch.months : {}),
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
        .map(([key, value]) => [
          key,
          wholeDebt && key === "status" && value === "UNPAID" ? "OWED" : value,
        ])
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
    wholeDebt,
    // Një muaj i vetëm mjafton: "Deri" merr të njëjtin muaj derisa të ndryshohet.
    setMonths(from, to) {
      const changedFrom = from !== periodFrom;
      if (from && to && from > to) {
        if (changedFrom) to = from;
        else from = to;
      } else if (changedFrom && from && !to) to = from;
      else if (changedFrom && !from && to === periodFrom) to = "";
      setFilters((previous) => ({
        ...previous,
        periodFrom: from,
        periodTo: to,
      }));
      setPage(1);
    },
    setFilter(key, value) {
      const next = { ...filters, [key]: value };
      if (invoices && key === "search") {
        const starts = !searching && value.trim();
        if (starts) {
          setBeforeSearch({ months: { periodFrom, periodTo }, sort });
          next.periodFrom = next.periodTo = "";
          if (!hasPayments(filters.status)) setSort(BY_STUDENT);
        } else if (beforeSearch && !value.trim()) {
          if (!hasMonths) Object.assign(next, beforeSearch.months);
          if (sort.key === BY_STUDENT.key) setSort(beforeSearch.sort);
          setBeforeSearch(null);
        }
      }
      setFilters(next);
      setPage(1);
    },
    clearFilters() {
      setBeforeSearch(null);
      setFilters({
        search: "",
        period: "",
        periodFrom: "",
        periodTo: "",
        status: "",
        method: "",
      });
      if (sort.key === LAST_PAID.key) setSort(NEWEST);
      setPage(1);
    },
    setStatus(status) {
      setFilters((previous) => ({ ...previous, status }));
      setSort(
        searching && !hasPayments(status) ? BY_STUDENT : defaultSort(status),
      );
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
