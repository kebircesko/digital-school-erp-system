import { useState } from "react";
import { t } from "../services/i18n.js";
import { monthLabel } from "../services/format";
import { usePaymentFocus } from "../hooks/usePaymentFocus";
const balanceOf = (row) =>
  Number(row.balance ?? Number(row.amount) - Number(row.paidAmount));
const sum = (rows) =>
  rows.reduce((total, row) => total + balanceOf(row), 0).toFixed(2);
// Paguhet gjithmonë muaji më i vjetër, prandaj mjaftojnë të parët.
const LIMIT = 3;
export default function OutstandingMonths({
  invoices,
  selectedId,
  open,
  paySeveral,
  hideSelected = false,
  focusPayment = false,
}) {
  const [showAll, setShowAll] = useState(false);
  const all = [...invoices].sort(
    (a, b) =>
      a.period.localeCompare(b.period) || a.number.localeCompare(b.number),
  );
  const oldest = all[0]?.period;
  const rows = hideSelected ? all.filter((row) => row.id !== selectedId) : all;
  const payable = rows.find(
    (row) => row.period === oldest && row.id !== selectedId,
  );
  const paymentRef = usePaymentFocus(focusPayment ? payable?.id : null);
  if (!rows.length) return null;
  const periods = [...new Set(rows.map((row) => row.period))];
  // Një muaj i vetëm i fshehur nuk ia vlen një buton.
  const visible =
    showAll || periods.length <= LIMIT + 1 ? periods : periods.slice(0, LIMIT);
  const title = hideSelected
    ? t("Borxhe të tjera të këtij nxënësi")
    : t("Muajt e papaguar");
  return (
    <section
      className="payment-months outstanding-months"
      aria-label={t("Muajt e papaguar")}
    >
      <div className="payment-months-heading">
        <div>
          <h3>{title}</h3>
          <p>{t("Borxhi gjithsej: {0} €", [sum(rows)])}</p>
        </div>
        {paySeveral && all.length > 1 && (
          <button type="button" className="secondary" onClick={paySeveral}>
            {t("Paguaj disa muaj bashkë")}
          </button>
        )}
      </div>
      {visible.map((period) => {
        const month = rows.filter((row) => row.period === period);
        return (
          <div
            key={period}
            className={
              "pay-month outstanding-month" +
              (month.some((row) => row.id === selectedId) ? " selected" : "")
            }
          >
            <div className="pay-month-head">
              <strong>{monthLabel(period)}</strong>
              <span>{sum(month)} €</span>
            </div>
            {period !== oldest && (
              <p>
                {t("Së pari duhet paguar plotësisht {0}.", [
                  monthLabel(oldest),
                ])}
              </p>
            )}
            {month.map((row) => (
              <div className="pay-invoice-line" key={row.id}>
                <span>
                  {row.courseName}
                  <small>
                    {row.number}
                    {Number(row.paidAmount) > 0 &&
                      " · " +
                        t("paguar {0} € nga {1} €", [
                          Number(row.paidAmount).toFixed(2),
                          Number(row.amount).toFixed(2),
                        ])}
                  </small>
                </span>
                {month.length > 1 && (
                  <span className="pay-line-balance">{sum([row])} €</span>
                )}
                {row.id === selectedId ? (
                  <small>{t("Fatura e hapur")}</small>
                ) : (
                  open && (
                    <button
                      ref={
                        focusPayment && row.id === payable?.id
                          ? paymentRef
                          : null
                      }
                      type="button"
                      className={period === oldest ? "primary" : "secondary"}
                      disabled={period !== oldest}
                      onClick={() => open(row)}
                    >
                      {month.length > 1
                        ? t("Paguaj këtë kurs")
                        : t("Paguaj këtë muaj")}
                    </button>
                  )
                )}
              </div>
            ))}
          </div>
        );
      })}
      {visible.length < periods.length && (
        <button
          type="button"
          className="text-button"
          onClick={() => setShowAll(true)}
        >
          {t("Shfaq edhe {0} muaj të tjerë", [periods.length - visible.length])}
        </button>
      )}
    </section>
  );
}
