import { useState } from "react";
import { X } from "lucide-react";
import { t } from "../services/i18n.js";

export default function WelcomeGuide({ user }) {
  const key = `guide-dismissed:${user.id}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(key) === "1");
  if (hidden) return null;
  const steps = [
    t("Shtypni Ctrl+K ose / për të gjetur nxënës, fatura ose faqe nga kudo."),
    t("Te “Faturat” përgatitni faturat e muajit dhe regjistroni pagesat."),
    t("Përmbledhja tregon faturat për të përgatitur dhe pagesat me vonesë."),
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
