import { t } from "../services/i18n.js";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../services/api";
import { monthLabel } from "../services/format";
import { InvoiceDialog } from "../components/InvoiceDialog";
import StudentLink from "../components/StudentLink";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";
import PdfAttendanceImport from "../components/PdfAttendanceImport";
import { presentCount } from "../services/attendance";
import { FilterTabs, Messages } from "../components/ListParts";
import BatchInvoices, { AttendanceCell } from "../components/BatchInvoices";
import SortableHeader from "../components/SortableHeader";
import AttendanceImport from "../components/AttendanceImport";
import { calendarMonth } from "../services/calendar-month.js";

// Muaji përgatitet në një listë të vetme, pa faqe, që "Zgjidh të gjithë" t'i kapë të gjithë.
async function loadPending(params, signal) {
  const load = (page) =>
    api(
      `/invoice-review/pending?${new URLSearchParams({ ...params, page, limit: "200" })}`,
      { signal },
    );
  const first = await load(1);
  const rest = await Promise.all(
    Array.from({ length: first.pages - 1 }, (_, i) => load(i + 2)),
  );
  return {
    ...first,
    period: params.period,
    items: [first, ...rest].flatMap((page) => page.items),
  };
}
const importStatus = {
  READY: "Gati për faturim",
  NO_ENROLLMENT: "Pa regjistrim në këtë kurs për muajin e zgjedhur.",
  INACTIVE: "Nxënësi është joaktiv.",
  PREVIOUS_UNPAID: "Muaji paraprak nuk është paguar plotësisht.",
  PREVIOUS_MISSING: "Mungon fatura e muajit paraprak.",
};
export default function BillingReview({ user, initialPeriod }) {
  const updates = useSchoolUpdates();
  const batchActive = useRef(false);
  const draftCache = useRef({});
  const selectionCache = useRef({});
  const importPanel = useRef(null);
  const [period, setPeriod] = useState(initialPeriod || calendarMonth()),
    [data, setData] = useState(null),
    [imports, setImports] = useState([]),
    [sourceFile, setSourceFile] = useState(""),
    [batchBusy, setBatchBusy] = useState(false),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [sort, setSort] = useState("studentName:asc"),
    [revision, setRevision] = useState(0),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [invoice, setInvoice] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    setPeriod(initialPeriod || calendarMonth());
  }, [initialPeriod]);
  useEffect(() => {
    if (user.role !== "ADMIN") return;
    const controller = new AbortController();
    setImports([]);
    api(
      `/attendance/imports?period=${period > calendarMonth() ? calendarMonth() : period}&billingPeriod=${period}`,
      { signal: controller.signal },
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setImports(result.items);
        // Importi i zgjedhur vlen vetëm nëse ekziston edhe për këtë muaj.
        setSourceFile((current) =>
          result.items.some((file) => file.filename === current) ? current : "",
        );
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [period, revision, updates, user.role]);
  useEffect(() => {
    if (batchActive.current) return;
    const controller = new AbortController();
    setError("");
    loadPending(
      {
        period,
        search: query,
        status,
        sort,
        ...(sourceFile ? { sourceFile } : {}),
      },
      controller.signal,
    )
      .then((d) => {
        if (!controller.signal.aborted) setData(d);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [period, query, status, sort, sourceFile, revision, updates]);
  const selectedImport = imports.find((file) => file.filename === sourceFile);
  // Rreshtat e muajit tjetër nuk duhen parë nën titullin e muajit të ri.
  const current = data?.period === period ? data : null;
  const waiting = current?.waiting ?? { unpaid: 0, missing: 0 };
  const previousMonth = calendarMonth(period === calendarMonth(1) ? 0 : -1);
  function changePeriod(value) {
    setPeriod(value);
    setData(null);
  }
  function selectImport(filename) {
    setSourceFile(filename);
    setSearch("");
    setQuery("");
    setStatus("");
  }
  function imported(month, filename, message) {
    // Paneli mbyllet, prandaj mesazhi shfaqet te faqja.
    setNotice(message);
    if (month) changePeriod(month);
    selectImport(filename);
    if (importPanel.current) importPanel.current.open = false;
    reload();
  }
  const [sortKey, sortDirection] = sort.split(":");
  function sortColumn(key) {
    setSort(
      `${key}:${sortKey === key && sortDirection === "asc" ? "desc" : "asc"}`,
    );
  }
  function reload() {
    setRevision((v) => v + 1);
    window.dispatchEvent(new Event("billing-updated"));
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t("Përgatit faturat")}</h1>
          <p>
            {user.role === "ADMIN"
              ? t(
                  "Zgjidh muajin, kontrollo shumat dhe regjistroji faturat bashkë.",
                )
              : t("Këto fatura i regjistron administratori; këtu i shihni.")}
          </p>
        </div>
        <button className="secondary" disabled={batchBusy} onClick={reload}>
          <RefreshCw size={16} />
          {t("Rifresko")}
        </button>
      </div>
      <Messages
        error={error}
        notice={notice}
        clearError={() => setError("")}
        clearNotice={() => setNotice("")}
      />
      {user.role === "ADMIN" && (
        <details className="attendance-disclosure" ref={importPanel}>
          <summary>{t("Ngarko vijueshmërinë nga PDF ose Excel")}</summary>
          <AttendanceImport refresh={imported} />
          <details className="attendance-excel-alternative">
            <summary>{t("Import nga PDF")}</summary>
            <PdfAttendanceImport imported={imported} />
          </details>
        </details>
      )}
      <section className="card monthly-invoices">
        <div className="table-toolbar billing-month">
          <div role="group" aria-label={t("Muaji")} className="month-choice">
            {[
              [calendarMonth(), t("Ky muaj")],
              [calendarMonth(1), t("Përgatit muajin e ardhshëm")],
            ].map(([value, label]) => (
              <button
                key={value}
                className="secondary"
                aria-label={label}
                aria-pressed={period === value}
                disabled={batchBusy}
                onClick={() => {
                  if (period !== value) changePeriod(value);
                }}
              >
                <strong>{monthLabel(value)}</strong>
                <small>
                  {value === calendarMonth() ? t("Ky muaj") : t("I ardhshmi")}
                </small>
              </button>
            ))}
          </div>
          <label>
            {t("Muaj tjetër")}
            <input
              aria-label={t("Muaji i faturës për aprovim")}
              disabled={batchBusy}
              type="month"
              required
              value={period}
              max={calendarMonth(1)}
              onChange={(e) => {
                if (e.target.value) changePeriod(e.target.value);
              }}
            />
          </label>
          <p className="billing-count" role="status">
            <strong>{current?.summary?.all ?? "…"}</strong>{" "}
            {t("pa faturë për {0}", [monthLabel(period)])}
          </p>
        </div>
        {waiting.unpaid + waiting.missing > 0 && (
          <div className="list-note billing-waiting">
            <p>
              {waiting.unpaid > 0 &&
                t("{0} nxënës dalin këtu pasi ta paguajnë {1}. ", [
                  waiting.unpaid,
                  monthLabel(previousMonth),
                ])}
              {waiting.missing > 0 &&
                t("{0} nxënës nuk e kanë ende faturën e {1}.", [
                  waiting.missing,
                  monthLabel(previousMonth),
                ])}
            </p>
            {waiting.missing > 0 && (
              <button
                className="secondary"
                disabled={batchBusy}
                onClick={() => changePeriod(previousMonth)}
              >
                {t("Shfaq {0}", [monthLabel(previousMonth)])}
              </button>
            )}
          </div>
        )}
        <div className="billing-review-filters">
          <input
            aria-label={t("Kërko nxënës, kurs ose grup për faturim")}
            placeholder={t("Kërko nxënës, kurs ose grup…")}
            value={search}
            maxLength={100}
            disabled={batchBusy}
            onChange={(e) => setSearch(e.target.value)}
          />
          {imports.length > 0 && (
            <select
              aria-label={t("Zgjidh importin e vijueshmërisë")}
              value={sourceFile}
              disabled={batchBusy}
              onChange={(e) => selectImport(e.target.value)}
            >
              <option value="">{t("Të gjitha importet")}</option>
              {imports.map((file) => (
                <option key={file.filename} value={file.filename}>
                  {file.filename} ({file.items.length})
                </option>
              ))}
            </select>
          )}
          <select
            aria-label={t("Rendit faturat")}
            disabled={batchBusy}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="studentName:asc">{t("Emri A–Zh")}</option>
            <option value="createdAt:desc">{t("Më të rejat")}</option>
            <option value="absences:desc">{t("Më shumë mungesa")}</option>
            {!["studentName:asc", "createdAt:desc", "absences:desc"].includes(
              sort,
            ) && (
              <option value={sort}>
                {
                  {
                    studentName: t("Nxënësi"),
                    absences: t("Mungesat"),
                    suggestedAmount: t("Shuma e faturës"),
                  }[sortKey]
                }{" "}
                {sortDirection === "asc" ? "↑" : "↓"}
              </option>
            )}
          </select>
        </div>
        <fieldset disabled={batchBusy}>
          <FilterTabs
            label={t("Filtro faturat e muajit")}
            value={status}
            options={[
              ["", t("Të gjithë"), current?.summary?.all],
              ["absences", t("Me mungesa"), current?.summary?.absences],
              ["regular", t("Pa mungesa"), current?.summary?.regular],
              ["missing", t("Pa vijueshmëri"), current?.summary?.missing],
            ]}
            onChange={setStatus}
          />
        </fieldset>
        {selectedImport && (
          <details
            className="import-students"
            open={selectedImport.items.some(
              (row) => !row.invoice && row.billingStatus !== "READY",
            )}
          >
            <summary>
              {t("{0} nxënës nga importi. Vijueshmëria: {1}. Faturimi: {2}.", [
                selectedImport.items.length,
                monthLabel(selectedImport.items[0].period),
                monthLabel(period),
              ])}
            </summary>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{t("Nxënësi")}</th>
                    <th>{t("Kursi")}</th>
                    <th>{t("Muaji i vijueshmërisë")}</th>
                    <th>{t("Prezent (P)")}</th>
                    <th>{t("Mungesa (A)")}</th>
                    <th>{t("Faturimi për {0}", [monthLabel(period)])}</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedImport.items.map((row) => (
                    <tr key={`${row.studentId}:${row.courseId}`}>
                      <td>
                        <StudentLink id={row.studentId}>
                          {row.studentName}
                        </StudentLink>
                      </td>
                      <td>{row.courseName}</td>
                      <td>{monthLabel(row.period)}</td>
                      <td>{presentCount(row)}</td>
                      <td>{row.absences}</td>
                      <td>
                        {row.invoice ? (
                          <button
                            className="secondary"
                            disabled={batchBusy}
                            onClick={() => setInvoice(row.invoice.id)}
                          >
                            {row.invoice.number} · {t("Hap faturën ekzistuese")}
                          </button>
                        ) : (
                          <>
                            <span>
                              {t(
                                importStatus[row.billingStatus] ?? "Pa faturë",
                              )}
                            </span>
                            {row.billingStatus === "PREVIOUS_UNPAID" &&
                              row.previousInvoice && (
                                <button
                                  className="secondary"
                                  disabled={batchBusy}
                                  onClick={() =>
                                    setInvoice(row.previousInvoice.id)
                                  }
                                >
                                  {t("Hap faturën e {0}", [
                                    monthLabel(row.previousPeriod),
                                  ])}
                                </button>
                              )}
                            {row.billingStatus === "PREVIOUS_MISSING" && (
                              <button
                                className="secondary"
                                disabled={batchBusy}
                                onClick={() => {
                                  changePeriod(row.previousPeriod);
                                  setStatus("");
                                }}
                              >
                                {t("Shfaq {0}", [
                                  monthLabel(row.previousPeriod),
                                ])}
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
        {user.role === "ADMIN"
          ? current?.items.length > 0 && (
              <BatchInvoices
                key={period}
                period={period}
                draftCache={draftCache}
                selectionCache={selectionCache}
                rows={current.items}
                sort={{ key: sortKey, direction: sortDirection }}
                onSort={sortColumn}
                priceSaved={(updated) =>
                  setData((previous) =>
                    previous
                      ? {
                          ...previous,
                          items: previous.items.map((row) =>
                            row.enrollmentId === updated.enrollmentId
                              ? updated
                              : row,
                          ),
                        }
                      : previous,
                  )
                }
                activeChanged={(value) => {
                  batchActive.current = value;
                  setBatchBusy(value);
                }}
                finished={(results) => {
                  const count = results.filter((r) => r.ok).length;
                  setNotice(
                    t("U regjistruan {0} fatura.{1}", [
                      count,
                      results.some((r) => !r.ok)
                        ? t(
                            " Disa kërkesa kërkojnë kontroll në listën e rifreskuar.",
                          )
                        : t(" Pagesat regjistrohen kur pranohen."),
                    ]),
                  );
                  batchActive.current = false;
                  setBatchBusy(false);
                  reload();
                }}
              />
            )
          : current?.items.length > 0 && (
              <div className="table-scroll">
                <table className="waiting-table">
                  <thead>
                    <tr>
                      {[
                        ["studentName", "Nxënësi"],
                        ["absences", "Mungesat"],
                        ["suggestedAmount", "Shuma e faturës"],
                      ].map(([key, label]) => (
                        <SortableHeader
                          key={key}
                          column={key}
                          label={t(label)}
                          sort={{ key: sortKey, direction: sortDirection }}
                          onSort={sortColumn}
                        />
                      ))}
                      <th>{t("Statusi")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {current.items.map((row) => (
                      <tr key={row.enrollmentId}>
                        <td>
                          <StudentLink id={row.studentId}>
                            <strong>{row.studentName}</strong>
                          </StudentLink>
                          <small>
                            {row.courseName} · {row.groupName}
                          </small>
                        </td>
                        <td>
                          <AttendanceCell row={row} />
                        </td>
                        <td>{Number(row.suggestedAmount).toFixed(2)} €</td>
                        <td>{t("Në pritje të adminit")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        {!current && !error && (
          <p className="empty" role="status">
            {t("Duke ngarkuar…")}
          </p>
        )}
        {current && !current.items.length && (
          <div className="empty">
            <p>
              {query || status || sourceFile
                ? t("Nuk u gjetën nxënës me këtë kërkim ose filtër.")
                : t("Nuk ka fatura të reja për të regjistruar për {0}.", [
                    monthLabel(period),
                  ])}
            </p>
            {(query || status || sourceFile) && (
              <button className="secondary" onClick={() => selectImport("")}>
                {t("Pastro kërkimin dhe filtrat")}
              </button>
            )}
          </div>
        )}
      </section>
      <details className="billing-attendance-help">
        <summary>{t("Si llogariten shumat dhe mungesat?")}</summary>
        <p>
          {t(
            "Zgjidhni nxënësit, kontrolloni mungesat dhe caktoni zbritjen në euro. Për muajin e ardhshëm shfaqet vijueshmëria e muajit paraprak. Sistemi nuk zbret automatikisht nga çmimi. Te raporti PDF numërohen direkt P-të dhe A-të; U, T dhe orët pa shënim nuk numërohen si prezenca. Për muajin e ardhshëm përfshihen regjistrimet e reja dhe nxënësit që kanë paguar muajin paraprak.",
          )}
        </p>
      </details>
      {invoice && (
        <InvoiceDialog
          id={invoice}
          pay
          close={() => setInvoice(null)}
          saved={reload}
          user={user}
        />
      )}
    </>
  );
}
