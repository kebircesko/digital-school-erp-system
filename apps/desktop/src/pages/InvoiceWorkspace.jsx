import { t } from "../services/i18n.js";
import { useEffect, useState } from "react";
import Finance from "./Finance";
import Payments from "./Payments";
import BillingReview from "./BillingReview";
export default function InvoiceWorkspace({
  user,
  initialView = "list",
  initialPeriod,
  initialSearch,
  initialStatus,
}) {
  const [view, setView] = useState(initialView);
  useEffect(() => setView(initialView), [initialView, initialPeriod]);
  const tabs = [
    ["review", `1. ${t("Përgatit faturat")}`],
    ["list", `2. ${t("Faturat")}`],
    ["payments", `3. ${t("Pagesat")}`],
  ];
  const search = view === initialView ? initialSearch : undefined;
  return (
    <>
      <div className="workspace-tabs" aria-label={t("Faturat dhe pagesat")}>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            className={view === id ? "active" : ""}
            aria-pressed={view === id}
            onClick={() => setView(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {view === "review" && (
        <BillingReview user={user} initialPeriod={initialPeriod} />
      )}
      {view === "list" && (
        <Finance
          user={user}
          initialSearch={search}
          initialStatus={view === initialView ? initialStatus : undefined}
        />
      )}
      {view === "payments" && <Payments user={user} initialSearch={search} />}
    </>
  );
}
