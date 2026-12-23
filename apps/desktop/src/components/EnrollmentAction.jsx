import { useState } from "react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import { calendarDay, date, monthLabel } from "../services/format";
import { useDialog } from "../hooks/useDialog";
import DateInput from "./DateInput";
import Lookup from "./Lookup";

const nextMonth = (day) => {
  const [year, month] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
};
// Përfundimi i regjistrimit ose kalimi në grup tjetër të të njëjtit kurs.
export default function EnrollmentAction({ kind, row, close, saved }) {
  const transfer = kind === "transfer";
  const start = row.startDate.slice(0, 10);
  // Ndërrimi bëhet më datën 1, në një muaj pas fillimit.
  const earliest = nextMonth(start);
  const upcoming = nextMonth(calendarDay());
  const [day, setDay] = useState(() =>
      calendarDay() < start ? start : calendarDay(),
    ),
    [month, setMonth] = useState(upcoming > earliest ? upcoming : earliest),
    [groupId, setGroupId] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useDialog(close, busy);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/enrollments/${row.id}/${kind}`, {
        method: transfer ? "POST" : "PATCH",
        body: JSON.stringify({
          version: row.version,
          ...(transfer
            ? { startDate: month + "-01", groupId }
            : { endDate: day }),
        }),
      });
      saved();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <section
        className="modal small"
        role="dialog"
        aria-modal="true"
        aria-labelledby="enrollment-action-title"
      >
        <h2 id="enrollment-action-title">
          {transfer ? t("Ndërro grupin") : t("Përfundo regjistrimin")}
        </h2>
        <p>
          <strong>
            {row.student.firstName} {row.student.lastName}
          </strong>{" "}
          · {row.course.name} / {row.group.name}
        </p>
        <form onSubmit={submit}>
          {transfer ? (
            <>
              <Lookup
                endpoint={`/groups?status=ACTIVE&courseId=${row.courseId}`}
                label={t("Grupi i ri")}
                exclude={row.groupId}
                value={groupId}
                onChange={setGroupId}
              />
              <label className="spaced">
                {t("Nga muaji")}
                <input
                  type="month"
                  required
                  min={earliest}
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </label>
              {month && groupId && (
                <p className="muted">
                  {t(
                    "Në grupin e vjetër deri në fund të muajit paraprak; në grupin e ri nga 1 {0}. Çmimi mbetet i njëjtë.",
                    [monthLabel(month)],
                  )}
                </p>
              )}
            </>
          ) : (
            <>
              <label>
                {t("Dita e fundit në grup")}
                <DateInput
                  required
                  min={start}
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
              </label>
              <p className="muted">
                {day > calendarDay()
                  ? t(
                      "Nxënësi mbetet në grup deri më {0}. Faturat ekzistuese ruhen.",
                      [date(day)],
                    )
                  : t(
                      "Pas këtij muaji nuk lëshohen më fatura për këtë grup. Faturat ekzistuese ruhen.",
                    )}
              </p>
            </>
          )}
          {error && (
            <div className="error" role="alert">
              {tm(error)}
            </div>
          )}
          <div className="modal-actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={close}
            >
              {t("Anulo")}
            </button>
            <button className="primary" disabled={busy}>
              {busy ? t("Duke ruajtur…") : t("Konfirmo")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
