import { useEffect, useState } from "react";
import { CalendarClock, ChevronDown, X } from "lucide-react";
import { t } from "../services/i18n.js";
import { api } from "../services/api";
import { endTime } from "../pages/Schedule";

const isoWeekday = (day = new Date()) => ((day.getDay() + 6) % 7) + 1;

const clock = () => new Date().toTimeString().slice(0, 5);
const isNow = (group, now) =>
  Boolean(group.durationMinutes) &&
  group.startTime <= now &&
  now < endTime(group.startTime, group.durationMinutes);
// Një rresht që mjafton pa e hapur listën: ora që po mbahet ose e ardhshmja.
function summary(groups, now) {
  const current = groups.filter((group) => isNow(group, now));
  if (current.length > 1)
    return t("Tani: {0} grupe në mësim", [current.length]);
  if (current.length)
    return t("Tani: {0}", [`${current[0].course?.name} · ${current[0].name}`]);
  const next = groups.find((group) => group.startTime > now);
  return next
    ? t("E ardhshme: {0}", [`${next.startTime} · ${next.course?.name}`])
    : t("Orët e sotme kanë përfunduar.");
}

// Paneli "Sot": orari i ditës, i mbyllur derisa të klikohet titulli.
export default function TodayPanel({ user }) {
  const [groups, setGroups] = useState(null);
  const finance = user.role !== "INSTRUCTOR";
  const key = `today-open:${user.id}`;
  // Instruktori i ka vetëm orët e veta, prandaj për të lista fillon e hapur.
  const [open, setOpen] = useState(
    () => (localStorage.getItem(key) ?? (finance ? "0" : "1")) === "1",
  );
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const timer = setInterval(() => setNow(clock()), 60000);
    return () => clearInterval(timer);
  }, []);
  function toggle() {
    localStorage.setItem(key, open ? "0" : "1");
    setOpen(!open);
  }
  useEffect(() => {
    const controller = new AbortController();
    api("/grades/schedule", { signal: controller.signal })
      .then((rows) => {
        const today = isoWeekday();
        setGroups(rows.filter((group) => group.days.includes(today)));
      })
      .catch(() => setGroups([]));
    return () => controller.abort();
  }, []);
  return (
    <section className="today-panel" aria-labelledby="today-title">
      <div className="today-schedule">
        <h2 id="today-title">
          <button
            type="button"
            className="today-toggle"
            aria-expanded={Boolean(groups?.length) && open}
            aria-controls="today-list"
            disabled={!groups?.length}
            onClick={toggle}
          >
            <CalendarClock size={18} aria-hidden="true" />
            <span>
              {finance ? t("Orët e sotme") : t("Orët e mia sot")}
              {groups?.length > 0 && ` (${groups.length})`}
            </span>
            <small>
              {groups === null
                ? t("Duke ngarkuar orarin…")
                : groups.length
                  ? summary(groups, now)
                  : t("Nuk ka orë të planifikuara sot.")}
            </small>
            {groups?.length > 0 && <ChevronDown size={18} aria-hidden="true" />}
          </button>
        </h2>
        {open && groups?.length > 0 && (
          <ul id="today-list">
            {groups.map((group) => (
              <li
                key={group.id}
                className={isNow(group, now) ? "now" : undefined}
              >
                <strong>
                  {group.startTime}
                  {group.durationMinutes
                    ? `–${endTime(group.startTime, group.durationMinutes)}`
                    : ""}
                </strong>
                <span>
                  {group.course?.name} · {group.name}
                </span>
                <small>
                  {t("{0} nxënës", [group._count?.enrollments ?? 0])}
                  {finance && group.instructor
                    ? ` · ${group.instructor.name}`
                    : ""}
                </small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function WelcomeGuide({ user }) {
  const key = `guide-dismissed:${user.id}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(key) === "1");
  if (hidden) return null;
  const steps =
    user.role === "INSTRUCTOR"
      ? [
          t("Te “Orari” shihni grupet tuaja për çdo ditë të javës."),
          t(
            "Te “Notat” zgjidhni grupin dhe shënoni notat për të gjithë njëherësh.",
          ),
          t("Shtypni Ctrl+K ose / për të gjetur shpejt një nxënës."),
        ]
      : [
          t(
            "Shtypni Ctrl+K ose / për të gjetur nxënës, fatura ose faqe nga kudo.",
          ),
          t(
            "Te “Faturat” përgatitni faturat e muajit dhe regjistroni pagesat.",
          ),
          t(
            "Përmbledhja tregon faturat për të përgatitur, pagesat me vonesë dhe orët e sotme.",
          ),
        ];
  return (
    <section className="welcome-guide" aria-label={t("Si të filloni")}>
      <div>
        <h2>{t("Si të filloni")}</h2>
        <ol>
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
      <button
        className="icon-button"
        aria-label={t("Mbyll udhëzuesin")}
        onClick={() => {
          localStorage.setItem(key, "1");
          setHidden(true);
        }}
      >
        <X size={18} />
      </button>
    </section>
  );
}
