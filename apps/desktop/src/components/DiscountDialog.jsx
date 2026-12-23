import { useState } from "react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import { euro, monthLabel } from "../services/format";
import { moneyInput } from "../services/money.mjs";
import { useDialog } from "../hooks/useDialog";
import DiscountDuration, {
  monthsBetween,
  nextBillable,
} from "./DiscountDuration";

// Zbritja e një nxënësi të regjistruar; vlen për faturat që ende s'janë lëshuar.
export default function DiscountDialog({ row, name, close, saved }) {
  const from = nextBillable(row.startDate, row.lastInvoiced);
  const expired = row.discountUntil && row.discountUntil < from;
  const [discount, setDiscount] = useState(
      expired ? "0.00" : Number(row.discount).toFixed(2),
    ),
    [months, setMonths] = useState(
      row.discountUntil && !expired
        ? String(monthsBetween(from, row.discountUntil))
        : "",
    ),
    [offer, setOffer] = useState(row.offer ?? ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useDialog(close, busy);
  async function submit(event) {
    event.preventDefault();
    if (Number(discount) > Number(row.monthlyPrice))
      return setError(t("Zbritja nuk mund ta tejkalojë çmimin."));
    setBusy(true);
    setError("");
    try {
      await api(`/enrollments/${row.id}/discount`, {
        method: "PATCH",
        body: JSON.stringify({
          discount,
          offer,
          version: row.version,
          ...(months && Number(discount) > 0
            ? { discountMonths: Number(months) }
            : {}),
        }),
      });
      window.dispatchEvent(new Event("student-updated"));
      window.dispatchEvent(new Event("billing-updated"));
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
        aria-label={t("Ndrysho zbritjen")}
      >
        <h2>{t("Ndrysho zbritjen")}</h2>
        <p>
          <strong>{name}</strong> · {row.course.name} · {euro(row.monthlyPrice)}
        </p>
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="stacked-fields">
            <label>
              {t("Zbritja mujore EUR")}
              <input
                autoFocus
                required
                inputMode="decimal"
                pattern="[0-9]+([.][0-9]{1,2})?"
                value={discount}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setDiscount(moneyInput(e.target.value))}
              />
            </label>
            <DiscountDuration
              value={months}
              onChange={setMonths}
              startDate={from}
              monthlyPrice={row.monthlyPrice}
              discount={discount}
            />
            <label>
              {t("Arsyeja (opsionale)")}
              <input
                maxLength={300}
                value={offer}
                onChange={(e) => setOffer(e.target.value)}
              />
            </label>
          </fieldset>
          <p className="muted">
            {t("Muajt numërohen nga {0}. Faturat e lëshuara nuk ndryshojnë.", [
              monthLabel(from),
            ])}
          </p>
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
              {busy ? t("Duke ruajtur…") : t("Ruaj zbritjen")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
