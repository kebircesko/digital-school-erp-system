import { t, tm } from "../services/i18n.js";
import { useContext, useEffect, useRef, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { api } from "../services/api";
import { StudentWorkspaceContext } from "./StudentLink";
import StudentModal from "./StudentModal";
import { InvoiceDialog, NewInvoiceDialog } from "./InvoiceDialog";
import { PaymentEditor } from "./PaymentEditor";
function paymentNotice(payment) {
  const nextPeriods = [
    ...new Set(
      payment.allocations
        .filter((a) => a.invoice.status === "PAID")
        .map((a) => {
          const next = new Date(a.invoice.period + "-01T00:00:00Z");
          next.setUTCMonth(next.getUTCMonth() + 1);
          return next.toISOString().slice(0, 7);
        }),
    ),
  ];
  return (
    t("Pagesa u regjistrua me sukses.") +
    (nextPeriods.length
      ? t(
          " Muaji pasues: {0}. Kontrolloni “Përgatit faturat” për regjistrimet që vazhdojnë.",
          [nextPeriods.join(", ")],
        )
      : t(" Mbetja qëndron te faturat e papaguara."))
  );
}
export default function QuickAccess({
  user,
  navigate,
  notify,
  showSearch = true,
}) {
  const openStudent = useContext(StudentWorkspaceContext);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");
  const [action, setAction] = useState(null);
  const [invoice, setInvoice] = useState(null);
  const [menu, setMenu] = useState(false);
  const input = useRef(null);
  const container = useRef(null);
  const canWrite = user.role !== "INSTRUCTOR";
  useEffect(() => {
    const close = (event) => {
      if (!container.current?.contains(event.target)) {
        setMenu(false);
        setSearch("");
      }
    };
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
    };
  }, []);
  useEffect(() => {
    setResults(null);
    setError("");
    if (!showSearch || !search.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api(
        `/students?${new URLSearchParams({
          search: search.trim(),
          limit: "6",
        })}`,
        {
          signal: controller.signal,
        },
      )
        .then((data) => {
          if (!controller.signal.aborted) setResults(data);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e.message);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, showSearch]);
  useEffect(() => {
    setSearch("");
  }, [showSearch]);
  function open(id) {
    setSearch("");
    openStudent(id);
  }
  return (
    <div
      className="quick-access"
      ref={container}
      onKeyDown={(event) => {
        if (event.target.closest('[role="dialog"]')) return;
        if (event.key === "Escape") {
          setSearch("");
          setMenu(false);
          input.current?.focus();
        }
      }}
    >
      {showSearch && (
        <div className="quick-search">
          <Search size={18} aria-hidden="true" />
          <input
            ref={input}
            aria-label={t("Kërko nxënës nga çdo faqe")}
            placeholder={t("Emër, prind ose telefon…")}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setMenu(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && search.trim()) {
                event.preventDefault();
                if (results?.total === 1) open(results.items[0].id);
                else {
                  navigate("students", {
                    search: search.trim(),
                  });
                  setSearch("");
                }
              }
            }}
          />
          {search ? (
            <button
              aria-label={t("Pastro kërkimin")}
              onClick={() => {
                setSearch("");
                input.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          ) : null}
          {search.trim() && (
            <div
              className="quick-results"
              aria-label={t("Rezultatet e kërkimit")}
            >
              {error ? (
                <p role="alert">{tm(error)}</p>
              ) : !results ? (
                <p role="status">{t("Duke kërkuar…")}</p>
              ) : (
                <>
                  {!results.items.length && <p>{t("Nuk u gjetën nxënës.")}</p>}
                  {results.items.map((student) => (
                    <button key={student.id} onClick={() => open(student.id)}>
                      <strong>
                        {student.firstName} {student.lastName}
                      </strong>
                      <small>
                        {student.parentName} · {student.parentPhone}
                      </small>
                      <span>{t("Hap profilin / pagesat →")}</span>
                    </button>
                  ))}
                  <button
                    className="text-button"
                    onClick={() => {
                      navigate("students", {
                        search: search.trim(),
                      });
                      setSearch("");
                    }}
                  >
                    {t("Shiko listën e plotë →")}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
      {canWrite && (
        <div className="quick-create">
          <button
            className="primary"
            aria-label={t("Veprim i ri")}
            aria-expanded={menu}
            aria-controls="quick-create-actions"
            onClick={() => {
              setMenu(!menu);
              setSearch("");
            }}
          >
            <Plus size={17} />
            <span className="create-label">{t("Veprim i ri")}</span>
          </button>
          {menu && (
            <div id="quick-create-actions" className="quick-results">
              {[
                ["student", t("Regjistro nxënës")],
                // API-ja lejon vetëm adminin të krijojë fatura.
                ...(user.role === "ADMIN"
                  ? [["invoice", t("Regjistro faturën")]]
                  : []),
                ["payment", t("Regjistro pagesë")],
              ].map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => {
                    setAction(id);
                    setMenu(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {action === "student" && (
        <StudentModal
          user={user}
          student="new"
          close={() => setAction(null)}
          saved={(student) => {
            setAction(null);
            open(student.id);
          }}
        />
      )}
      {action === "invoice" && (
        <NewInvoiceDialog
          close={() => setAction(null)}
          created={(row) => {
            setAction(null);
            setInvoice(row.id);
          }}
        />
      )}
      {action === "payment" && (
        <PaymentEditor
          close={() => setAction(null)}
          saved={(payment) => {
            setAction(null);
            notify(paymentNotice(payment));
          }}
        />
      )}
      {invoice && (
        <InvoiceDialog
          id={invoice}
          pay
          user={user}
          close={() => setInvoice(null)}
        />
      )}
    </div>
  );
}
