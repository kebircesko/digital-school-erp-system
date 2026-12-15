import { useEffect, useState } from "react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";

const dayNames = () => [
  t("E hënë"),
  t("E martë"),
  t("E mërkurë"),
  t("E enjte"),
  t("E premte"),
  t("E shtunë"),
  t("E diel"),
];

export function endTime(start, minutes) {
  const [hours, mins] = start.split(":").map(Number);
  const total = hours * 60 + mins + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

// Orari javor i ndërtuar nga ditët dhe ora e grupeve aktive.
export default function Schedule() {
  const [groups, setGroups] = useState([]),
    [error, setError] = useState(""),
    [instructor, setInstructor] = useState("");
  useEffect(() => {
    api("/grades/schedule")
      .then(setGroups)
      .catch((e) => setError(e.message));
  }, []);
  const instructors = [
    ...new Map(groups.map((g) => [g.instructor.id, g.instructor])).values(),
  ];
  const visible = instructor
    ? groups.filter((g) => g.instructor.id === instructor)
    : groups;
  const names = dayNames();
  const today = ((new Date().getDay() + 6) % 7) + 1;
  return (
    <section className="page schedule-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t("MËSIMI")}</span>
          <h1>{t("Orari javor")}</h1>
          <p>
            {t("{0} grupe aktive · {1} orë mësimi në javë", [
              visible.length,
              visible.reduce((sum, group) => sum + group.days.length, 0),
            ])}
          </p>
        </div>
      </div>
      {instructors.length > 1 && (
        <div className="toolbar filter-bar">
          <label>
            {t("Instruktori")}
            <select
              value={instructor}
              onChange={(e) => setInstructor(e.target.value)}
            >
              <option value="">{t("Të gjithë")}</option>
              {instructors.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {error && (
        <div className="error" role="alert">
          {tm(error)}
        </div>
      )}
      <div className="schedule-grid">
        {names.map((name, index) => {
          const day = index + 1;
          const items = visible.filter((g) => g.days.includes(day));
          return (
            <div
              key={day}
              className={`schedule-day${day === today ? " today" : ""}`}
            >
              <h3>{name}</h3>
              {items.length ? (
                items.map((group) => (
                  <article key={group.id} className="schedule-item">
                    <strong>
                      {group.startTime}–
                      {endTime(group.startTime, group.durationMinutes)}
                    </strong>
                    <span>{group.course.name}</span>
                    <small>
                      {group.name} · {group.instructor.name}
                    </small>
                    <small>
                      {group._count.enrollments}/{group.capacity} {t("nxënës")}
                    </small>
                  </article>
                ))
              ) : (
                <p className="schedule-empty">{t("Pa orë")}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
