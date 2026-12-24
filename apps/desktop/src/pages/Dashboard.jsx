import { t, tm, getLocale } from "../services/i18n.js";
import { useState, useEffect } from "react";
import {
  RefreshCw,
  Users,
  UserCheck,
  Receipt,
  ArrowUpRight,
  Bell,
  Wallet,
} from "lucide-react";
import { api } from "../services/api";
import { euro } from "../services/format";
import PaymentReminders from "../components/PaymentReminders";
import TodayPanel, { WelcomeGuide } from "../components/TodayPanel";
export default function DashboardPage({
  user,
  invoiceReminders,
  openReview,
  navigate,
  focusPayments,
  openSettings,
}) {
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  // Rrit çelësin që lista e pagesave të hapet te "Me vonesë".
  const [overdueView, setOverdueView] = useState(0);
  const loaded = Boolean(data);
  useEffect(() => {
    if (focusPayments && loaded)
      document.getElementById("payment-reminders")?.scrollIntoView({
        behavior: "smooth",
      });
  }, [focusPayments, loaded]);
  useEffect(() => {
    if (overdueView)
      document.getElementById("payment-reminders")?.scrollIntoView({
        behavior: "smooth",
      });
  }, [overdueView]);
  function load() {
    setError("");
    api("/dashboard")
      .then(setData)
      .catch((e) => setError(e.message));
  }
  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener("focus", load);
    window.addEventListener("billing-updated", load);
    window.addEventListener("student-updated", load);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener("billing-updated", load);
      window.removeEventListener("student-updated", load);
    };
  }, []);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t("Mirë se erdhe, {0}.", [user.name.split(" ")[0]])}</h1>
          <p>{t("Çka kërkon vëmendje sot.")}</p>
        </div>
        <button className="secondary" onClick={load}>
          <RefreshCw size={16} />
          {t("Rifresko")}
        </button>
      </div>
      <WelcomeGuide user={user} />
      {error ? (
        <div className="error" role="alert">
          {tm(error)}
        </div>
      ) : !data ? (
        <div className="empty">{t("Duke ngarkuar statistikat…")}</div>
      ) : (
        <>
          <div className="stats dashboard-stats">
            {data.financial ? (
              <>
                <Stat
                  label={
                    user.role === "ADMIN"
                      ? t("Fatura për të përgatitur")
                      : t("Fatura në pritje të adminit")
                  }
                  onClick={() => openReview()}
                  value={invoiceReminders?.total ?? "…"}
                  icon={<Receipt />}
                  text={t("{0} këtë muaj, {1} muajin e ardhshëm", [
                    invoiceReminders?.current.count ?? "…",
                    invoiceReminders?.next.count ?? "…",
                  ])}
                />
                <Stat
                  label={t("Pagesa me vonesë")}
                  onClick={() => setOverdueView((value) => value + 1)}
                  value={data.financial.reminders?.overdue.total ?? 0}
                  icon={<Bell />}
                  text={t("Borxhi total: {0}", [
                    euro(data.financial.outstanding),
                  ])}
                />
                <Stat
                  label={t("Arkëtuar sot")}
                  onClick={() => navigate("financial", { preset: "day" })}
                  value={euro(data.financial.daily)}
                  icon={<Wallet />}
                  text={t("Shiko pagesat e sotme")}
                  green
                />
                <Stat
                  label={t("Arkëtuar këtë muaj")}
                  onClick={() => navigate("financial", { preset: "month" })}
                  value={euro(data.financial.monthly)}
                  icon={<Wallet />}
                  text={t("Shiko raportin e muajit")}
                  green
                />
              </>
            ) : (
              <>
                <Stat
                  label={t("Nxënësit e mi")}
                  onClick={() => navigate("students", { status: "ACTIVE" })}
                  value={data.active}
                  icon={<UserCheck />}
                  text={t("Aktivë në grupet e mia")}
                  green
                />
                <Stat
                  label={t("Grupet e mia")}
                  onClick={() => navigate("groups")}
                  value={data.groups}
                  icon={<Users />}
                  text={t("Grupe aktive")}
                />
              </>
            )}
          </div>
          <TodayPanel user={user} />
          {data.financial?.reminders && (
            <PaymentReminders
              user={user}
              key={overdueView}
              initialTab={overdueView ? "overdue" : undefined}
              reminders={data.financial.reminders}
              refresh={load}
              canEmail={user.role === "ADMIN"}
              openSettings={openSettings}
            />
          )}
        </>
      )}
    </>
  );
}
function Stat({ label, value, icon, text, green = false, onClick }) {
  return (
    <button
      className="stat card actionable-card"
      onClick={onClick}
      aria-label={t("{0}: {1}. Hap listën", [label, value])}
    >
      <div>
        <span>{label}</span>
        <div className={green ? "stat-icon green" : "stat-icon"}>{icon}</div>
      </div>
      <strong>{value.toLocaleString(getLocale())}</strong>
      <p>
        {text} <ArrowUpRight size={13} />
      </p>
    </button>
  );
}
