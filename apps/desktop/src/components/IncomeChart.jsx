import { useEffect, useState } from "react";
import { t } from "../services/i18n.js";
import { api } from "../services/api";
import { euro } from "../services/format";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";

// Arkëtimet sipas muajve të vitit aktual.
export default function IncomeChart() {
  const updates = useSchoolUpdates();
  const [chart, setChart] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    api("/dashboard", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setChart(data.financial?.chart ?? null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [updates]);
  if (!chart) return null;
  const max = Math.max(1, ...chart.map((item) => Number(item.amount)));
  return (
    <section className="card income-chart">
      <h2>{t("Arkëtimet mujore")}</h2>
      <div className="chart-bars">
        {chart.map((item) => (
          <div key={item.month} title={`${item.month}: ${item.amount} €`}>
            {Number(item.amount) > 0 && <small>{euro(item.amount)}</small>}
            <div
              style={{
                height: Math.max(2, (140 * Number(item.amount)) / max),
              }}
            />
            <span>{item.month.slice(5)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
