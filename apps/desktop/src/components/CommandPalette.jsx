import { t } from "../services/i18n.js";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Search, CornerDownLeft, Users, Receipt } from "lucide-react";
import { api } from "../services/api";
import { StudentWorkspaceContext } from "./StudentLink";
import { useDialog } from "../hooks/useDialog";

const fold = (text) =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

function isTyping(target) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

// Ctrl+K ose "/" hap paletën: faqet, veprimet e shpejta, nxënësit dhe faturat.
export default function CommandPalette({ user, navigation, navigate }) {
  const openStudent = useContext(StudentWorkspaceContext);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [remote, setRemote] = useState({ students: [], invoices: [] });
  const [active, setActive] = useState(0);
  const input = useRef(null);
  useDialog(() => setOpen(false), false, open);
  const canFinance = user.role !== "INSTRUCTOR";

  useEffect(() => {
    const onKey = (event) => {
      const combo =
        (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      const slash = event.key === "/" && !isTyping(event.target);
      if (!combo && !slash) return;
      if (!open && document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      setOpen((value) => !value);
    };
    const openEvent = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("open-command-palette", openEvent);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("open-command-palette", openEvent);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    setRemote({ students: [], invoices: [] });
    requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  useEffect(() => {
    const text = query.trim();
    if (!open || text.length < 2) {
      setRemote({ students: [], invoices: [] });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ search: text, limit: "5" });
      Promise.all([
        api(`/students?${params}`, { signal: controller.signal }).catch(
          () => null,
        ),
        canFinance
          ? api(`/invoices?${params}`, { signal: controller.signal }).catch(
              () => null,
            )
          : null,
      ]).then(([students, invoices]) => {
        if (controller.signal.aborted) return;
        setRemote({
          students: students?.items ?? [],
          invoices: invoices?.items ?? [],
        });
      });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, canFinance]);

  const items = useMemo(() => {
    const text = fold(query.trim());
    const actions = [
      {
        id: "new-student",
        label: t("Shto nxënës të ri"),
        group: t("Veprime"),
        run: () => navigate("students", { create: true }),
        hidden: user.role === "INSTRUCTOR",
      },
      {
        id: "new-payment",
        label: t("Regjistro pagesë"),
        group: t("Veprime"),
        run: () => navigate("invoices", { view: "list" }),
        hidden: !canFinance,
      },
      {
        id: "grades",
        label: t("Shëno notat"),
        group: t("Veprime"),
        run: () => navigate("grades"),
      },
      {
        id: "debts",
        label: t("Shiko borxhet me vonesë"),
        group: t("Veprime"),
        run: () => navigate("debts", { status: "OVERDUE" }),
        hidden: !canFinance,
      },
    ].filter((item) => !item.hidden);
    const pages = navigation.map((item) => ({
      id: `page:${item.id}`,
      label: item.label,
      group: t("Faqet"),
      icon: item.icon,
      run: () => navigate(item.id),
    }));
    const score = (label) => {
      const value = fold(label);
      if (!text) return 0;
      if (value.startsWith(text)) return 3;
      if (value.split(/\s+/).some((word) => word.startsWith(text))) return 2;
      return value.includes(text) ? 1 : -1;
    };
    const ranked = [...pages, ...actions]
      .map((item) => ({ item, rank: score(item.label) }))
      .filter(({ rank }) => rank >= 0)
      .sort((a, b) => b.rank - a.rank)
      .map(({ item }) => item);
    // Grupet mbeten bashkë; grupi me rezultatin më të mirë del i pari.
    const order = text
      ? [...new Set(ranked.map((item) => item.group))]
      : [t("Veprime"), t("Faqet")];
    const local = order.flatMap((group) =>
      ranked.filter((item) => item.group === group),
    );
    const students = remote.students.map((s) => ({
      id: `student:${s.id}`,
      label: `${s.firstName} ${s.lastName}`,
      hint: s.parentName || s.phone || "",
      group: t("Nxënësit"),
      icon: Users,
      run: () => openStudent(s.id),
    }));
    const invoices = remote.invoices.map((i) => ({
      id: `invoice:${i.id}`,
      label: `${i.number} · ${i.studentName ?? ""}`,
      hint: i.period ?? "",
      group: t("Faturat"),
      icon: Receipt,
      run: () => navigate("invoices", { view: "list", search: i.number }),
    }));
    const raw = query.trim();
    const allStudents =
      students.length > 0
        ? [
            {
              id: "students:all",
              label: t("Shiko të gjithë nxënësit për “{0}”", [raw]),
              group: t("Nxënësit"),
              icon: Users,
              run: () => navigate("students", { search: raw }),
            },
          ]
        : [];
    return [
      ...local.slice(0, text ? 8 : 12),
      ...students,
      ...allStudents,
      ...invoices,
    ];
  }, [query, remote, navigation, navigate, openStudent, user.role, canFinance]);

  useEffect(() => {
    setActive((value) => Math.min(value, Math.max(items.length - 1, 0)));
  }, [items.length]);

  if (!open) return null;
  function choose(item) {
    setOpen(false);
    item?.run();
  }
  let lastGroup = null;
  return (
    <div
      className="modal-backdrop palette-backdrop"
      onClick={() => setOpen(false)}
    >
      <section
        className="command-palette"
        role="dialog"
        aria-modal="true"
        aria-label={t("Kërko kudo")}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="palette-input">
          <Search size={18} aria-hidden="true" />
          <input
            ref={input}
            value={query}
            placeholder={t("Kërko faqe, veprim, nxënës ose faturë…")}
            aria-label={t("Kërko kudo")}
            aria-controls="palette-list"
            aria-activedescendant={
              items[active] ? `palette-${active}` : undefined
            }
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((value) => (value + 1) % Math.max(items.length, 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive(
                  (value) =>
                    (value - 1 + items.length) % Math.max(items.length, 1),
                );
              } else if (event.key === "Enter") {
                event.preventDefault();
                choose(items[active]);
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <ul id="palette-list" role="listbox">
          {items.length === 0 && (
            <li className="palette-empty">
              {query.trim().length < 2
                ? t("Shkruani të paktën 2 shkronja për të kërkuar nxënës.")
                : t("Asnjë rezultat.")}
            </li>
          )}
          {items.map((item, index) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const Icon = item.icon ?? CornerDownLeft;
            return [
              header && (
                <li
                  key={`h:${header}`}
                  className="palette-group"
                  role="presentation"
                >
                  {header}
                </li>
              ),
              <li
                key={item.id}
                id={`palette-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "active" : ""}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(item)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
                {item.hint && <small>{item.hint}</small>}
              </li>,
            ];
          })}
        </ul>
        <footer className="palette-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> {t("lëviz")}
          </span>
          <span>
            <kbd>Enter</kbd> {t("hap")}
          </span>
          <span>
            <kbd>Ctrl</kbd>+<kbd>K</kbd> {t("ose")} <kbd>/</kbd>{" "}
            {t("nga çdo faqe")}
          </span>
        </footer>
      </section>
    </div>
  );
}
