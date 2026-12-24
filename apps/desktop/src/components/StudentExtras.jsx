import { useEffect, useState } from "react";
import { Mail } from "lucide-react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import { calendarDay, date, dateTime, monthLabel } from "../services/format";

function previousMonth() {
  const [year, month] = calendarDay().slice(0, 7).split("-").map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
}

// Notat dhe njoftimet me email për prindin, në profilin e nxënësit.
export default function StudentExtras({ student, role }) {
  const canNotify = role !== "INSTRUCTOR";
  const [grades, setGrades] = useState([]),
    [notifications, setNotifications] = useState([]),
    [period, setPeriod] = useState(previousMonth()),
    [allGrades, setAllGrades] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");

  useEffect(() => {
    api(`/grades?studentId=${student.id}`)
      .then(setGrades)
      .catch(() => setGrades([]));
    if (canNotify)
      api(`/notifications?studentId=${student.id}`)
        .then(setNotifications)
        .catch(() => setNotifications([]));
  }, [student.id, canNotify]);

  async function send(type) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api("/notifications", {
        method: "POST",
        body: JSON.stringify({
          studentId: student.id,
          type,
          ...(type === "ATTENDANCE" ? { period } : {}),
        }),
      });
      setNotifications([result, ...notifications]);
      setNotice(`${t("Email-i u dërgua te")} ${result.recipient}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="student-extras">
      <section className="card student-extra-card">
        <h3>{t("Notat")}</h3>
        {grades.length ? (
          <table>
            <tbody>
              {grades.slice(0, allGrades ? undefined : 10).map((grade) => (
                <tr key={grade.id}>
                  <td>{date(grade.date)}</td>
                  <td>{grade.course.name}</td>
                  <td>{grade.title}</td>
                  <td>
                    <strong>
                      {grade.score}/{grade.maxScore}
                    </strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">{t("Ende nuk ka nota.")}</p>
        )}
        {!allGrades && grades.length > 10 && (
          <button
            type="button"
            className="text-button"
            onClick={() => setAllGrades(true)}
          >
            {t("Shfaq të gjitha ({0})", [grades.length])}
          </button>
        )}
      </section>
      {canNotify && (
        <section className="card student-extra-card">
          <h3>
            <Mail size={16} /> {t("Njoftimet për prindin")}
          </h3>
          {student.parentEmail ? (
            <>
              <p className="muted">{student.parentEmail}</p>
              <div className="student-profile-actions">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => send("INVOICES")}
                >
                  {t("Dërgo faturat e papaguara")}
                </button>
                <input
                  type="month"
                  aria-label={t("Muaji i vijueshmërisë")}
                  value={period}
                  max={calendarDay().slice(0, 7)}
                  onChange={(e) => setPeriod(e.target.value)}
                />
                <button
                  className="secondary"
                  disabled={busy || !period}
                  onClick={() => send("ATTENDANCE")}
                >
                  {t("Dërgo vijueshmërinë")} ({monthLabel(period)})
                </button>
              </div>
            </>
          ) : (
            <p className="muted">
              {t(
                "Shtoni email-in e prindit te “Ndrysho të dhënat” për të dërguar njoftime.",
              )}
            </p>
          )}
          {error && (
            <div className="error" role="alert">
              {tm(error)}
            </div>
          )}
          {notice && (
            <div className="success" role="status">
              {notice}
            </div>
          )}
          {notifications.length > 0 && (
            <ul className="notification-list">
              {notifications.slice(0, 5).map((item) => (
                <li key={item.id}>
                  {dateTime(item.createdAt)} ·{" "}
                  {item.type === "INVOICES"
                    ? t("Faturat")
                    : item.type === "REMINDER_UPCOMING"
                      ? t("Kujtesë para afatit")
                      : item.type === "REMINDER_OVERDUE"
                        ? t("Kujtesë për vonesë")
                        : t("Vijueshmëria")}{" "}
                  · {item.status === "SENT" ? t("U dërgua") : t("Dështoi")}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
