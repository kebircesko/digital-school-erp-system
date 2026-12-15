import { useEffect, useState } from "react";
import {
  CalendarClock,
  GraduationCap,
  UserPlus,
  Wallet,
  Search,
  X,
} from "lucide-react";
import { t } from "../services/i18n.js";
import { api } from "../services/api";
import { euro } from "../services/format";
import { endTime } from "../pages/Schedule";

const isoWeekday = (day = new Date()) => ((day.getDay() + 6) % 7) + 1;

// Paneli "Sot": orari i ditës dhe veprimet më të shpeshta sipas rolit.
export default function TodayPanel({ user, data, navigate }) {
  const [groups, setGroups] = useState(null);
  const finance = user.role !== "INSTRUCTOR";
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
  const actions = [
    finance && {
      label: t("Nxënës i ri"),
      icon: UserPlus,
      run: () => navigate("students", { create: true }),
    },
    finance && {
      label: t("Regjistro pagesë"),
      icon: Wallet,
      run: () => navigate("invoices", { view: "list" }),
    },
    {
      label: t("Shëno notat"),
      icon: GraduationCap,
      run: () => navigate("grades"),
    },
    {
      label: t("Kërko kudo"),
      icon: Search,
      run: () => window.dispatchEvent(new Event("open-command-palette")),
    },
  ].filter(Boolean);
  return (
    <section className="today-panel" aria-labelledby="today-title">
      <div className="today-schedule">
        <h2 id="today-title">
          <CalendarClock size={18} aria-hidden="true" />
          {user.role === "INSTRUCTOR" ? t("Orët e mia sot") : t("Orët e sotme")}
        </h2>
        {groups === null ? (
          <p className="muted">{t("Duke ngarkuar orarin…")}</p>
        ) : groups.length === 0 ? (
          <p className="muted">{t("Nuk ka orë të planifikuara sot.")}</p>
        ) : (
          <ul>
            {groups.map((group) => (
              <li key={group.id}>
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
      <div className="today-side">
        {finance && data?.financial && (
          <div className="today-cash">
            <span>{t("Arkëtuar sot")}</span>
            <strong>{euro(data.financial.daily)}</strong>
            <small>{t("Këtë muaj: {0}", [euro(data.financial.monthly)])}</small>
          </div>
        )}
        <div className="today-actions">
          {actions.map((action) => (
            <button
              key={action.label}
              className="secondary"
              onClick={action.run}
            >
              <action.icon size={16} aria-hidden="true" />
              {action.label}
            </button>
          ))}
        </div>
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
          t("Paneli “Sot” tregon orët e ditës dhe veprimet më të shpeshta."),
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
