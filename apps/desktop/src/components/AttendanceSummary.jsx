import { t, tm } from "../services/i18n.js";
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../services/api";
import { calendarDay, monthLabel } from "../services/format";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";
export default function AttendanceSummary({
  studentId,
  courseId,
  initialPeriod,
  disabled = false,
}) {
  const [period, setPeriod] = useState(
    initialPeriod || calendarDay().slice(0, 7),
  );
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  const updates = useSchoolUpdates();
  const key = `${studentId}:${courseId ?? ""}:${period}:${revision}:${updates}`;
  useEffect(() => {
    if (!studentId || !period) return;
    const controller = new AbortController();
    const params = new URLSearchParams({
      studentId,
      period,
      ...(courseId
        ? {
            courseId,
          }
        : {}),
    });
    api(`/attendance/summary?${params}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted)
          setState({
            key,
            data,
          });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setState({
            key,
            error: error.message,
          });
      });
    return () => controller.abort();
  }, [key, studentId, courseId, period]);
  useEffect(() => {
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  if (!studentId) return null;
  const current = state?.key === key ? state : null;
  return (
    <section
      className="payment-attendance"
      aria-label={t("Vijueshmëria për pagesën")}
    >
      <div className="payment-attendance-heading">
        <div>
          <h3>{t("Vijueshmëria")}</h3>
          <p>{t("Kontrolloni P, A, U dhe T për muajin përpara pagesës.")}</p>
        </div>
        <label>
          {t("Muaji i vijueshmërisë")}
          <input
            aria-label={t("Muaji i vijueshmërisë")}
            type="month"
            value={period}
            disabled={disabled}
            onChange={(event) => setPeriod(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="secondary"
          aria-label={t("Rifresko vijueshmërinë")}
          disabled={disabled}
          onClick={() => setRevision((value) => value + 1)}
        >
          <RefreshCw size={15} />
        </button>
      </div>
      {!period ? (
        <p>{t("Zgjidhni muajin që dëshironi të kontrolloni.")}</p>
      ) : !current ? (
        <p role="status">
          {t("Duke ngarkuar vijueshmërinë për {0}…", [monthLabel(period)])}
        </p>
      ) : current.error ? (
        <p className="error" role="alert">
          {tm(current.error)}
        </p>
      ) : current.data.items.length ? (
        current.data.items.map((row) => (
          <div className="attendance-course-summary" key={row.courseId}>
            <strong>
              {row.courseName} · {monthLabel(period)}
            </strong>
            <dl className="attendance-status-counts">
              {[
                ["P", t("Prezent")],
                ["A", t("Mungesa")],
                [t("U"), t("E papërcaktuar")],
                [t("T"), t("Vonesë")],
              ].map(([code, label]) => (
                <div
                  key={code}
                  className={`attendance-count-${code.toLowerCase()}`}
                >
                  <dt>
                    {code} · {label}
                  </dt>
                  <dd>{row.counts[code] ?? "—"}</dd>
                </div>
              ))}
            </dl>
            <p className="attendance-source">
              {t("{0} orë gjithsej", [row.totalLessons])}
              {row.counts.unmarked > 0
                ? t(" · {0} pa shënim", [row.counts.unmarked])
                : ""}{" "}
              {t("· Burimi: {0}", [row.sourceFile])}
            </p>
            {!row.hasStatusBreakdown && (
              <p className="attendance-source">
                {t(
                  "Importi Excel me numra jep P/A; U dhe T nuk janë regjistruar në atë model.",
                )}
              </p>
            )}
          </div>
        ))
      ) : (
        <p className="attendance-no-data">
          {courseId
            ? t(
                "Nuk ka vijueshmëri të ngarkuar për {0} për këtë nivel. Ngarkojeni te Përgatit faturat.",
                [monthLabel(period)],
              )
            : t(
                "Nuk ka vijueshmëri të ngarkuar për {0} për këtë nxënës. Ngarkojeni te Përgatit faturat.",
                [monthLabel(period)],
              )}
        </p>
      )}
      {initialPeriod && initialPeriod !== period && (
        <p className="attendance-source">
          {t("Muaji i faturës për këtë pagesë: {0}.", [
            monthLabel(initialPeriod),
          ])}
        </p>
      )}
    </section>
  );
}
