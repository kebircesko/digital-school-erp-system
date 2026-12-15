import DateInput from "./DateInput";
import { t, tm } from "../services/i18n.js";
import { useState, useEffect } from "react";

import { useDialog } from "../hooks/useDialog";
import { usePaymentFocus } from "../hooks/usePaymentFocus";
import { api } from "../services/api";
import Lookup from "./Lookup";

import AttendanceSummary from "./AttendanceSummary";

import { calendarDay, monthLabel } from "../services/format";

function cents(value) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) return null;
  const [whole, decimal = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(decimal.padEnd(2, "0"));
}
function amount(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

export function PaymentEditor({ close, saved }) {
  const [studentId, setStudentId] = useState(""),
    [invoices, setInvoices] = useState([]),
    [allocations, setAllocations] = useState({}),
    [method, setMethod] = useState("CASH"),
    [paidAt, setPaidAt] = useState(calendarDay),
    [notes, setNotes] = useState(""),
    [key] = useState(crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  const firstAllocatedId = invoices.find((row) => row.id in allocations)?.id;
  const amountRef = usePaymentFocus(firstAllocatedId);
  useDialog(close, busy);
  useEffect(() => {
    setInvoices([]);
    setAllocations({});
    setError("");
    setLoading(Boolean(studentId));
    if (!studentId) return;
    const controller = new AbortController();
    api("/reports/debts?studentId=" + studentId, {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) {
          const rows = result.items
            .flatMap((r) => r.invoices)
            .sort(
              (a, b) =>
                a.period.localeCompare(b.period) ||
                a.number.localeCompare(b.number),
            );
          setInvoices(rows);
          if (rows.length)
            setAllocations(
              Object.fromEntries(
                rows
                  .filter((row) => row.period === rows[0].period)
                  .map((row) => [
                    row.id,
                    amount(cents(row.amount) - cents(row.paidAmount)),
                  ]),
              ),
            );
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [studentId]);
  const total = Object.values(allocations).reduce(
    (sum, a) => sum + (cents(a) ?? 0n),
    0n,
  );
  function blocked(invoice) {
    return invoices.some(
      (older) =>
        older.period < invoice.period &&
        (cents(allocations[older.id] ?? "0") ?? 0n) <
          cents(older.amount) - cents(older.paidAmount),
    );
  }
  const invalidOrder = invoices.some(
    (invoice) => invoice.id in allocations && blocked(invoice),
  );
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (invalidOrder)
        throw new Error(
          t("Mbyllni fillimisht muajt më të vjetër të papaguar."),
        );
      if (
        !Object.keys(allocations).length ||
        Object.values(allocations).some((v) => !cents(v))
      )
        throw new Error(
          t(
            "Zgjidhni faturat dhe vendosni shuma pozitive me dy shifra dhjetore.",
          ),
        );
      const payment = await api("/payments", {
        method: "POST",
        body: JSON.stringify({
          studentId,
          idempotencyKey: key,
          amount: amount(total),
          method,
          paidAt,
          notes,
          allocations: Object.entries(allocations).map(
            ([invoiceId, amount]) => ({
              invoiceId,
              amount,
            }),
          ),
        }),
      });
      window.dispatchEvent(new Event("billing-updated"));
      saved(payment);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <section className="modal wide" role="dialog" aria-modal="true">
        <div className="modal-heading">
          <h2>{t("Regjistro pagesë")}</h2>
          <button disabled={busy} onClick={close}>
            ×
          </button>
        </div>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <Lookup
              endpoint="/students"
              label={t("Nxënësi")}
              value={studentId}
              onChange={setStudentId}
            />
            <div className="form-grid spaced">
              <label>
                {t("Metoda")}
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  <option value="CASH">{t("Para të gatshme")}</option>
                  <option value="BANK">{t("Bankë")}</option>
                </select>
              </label>
              <label>
                {t("Data e pagesës")}
                <DateInput
                  required
                  value={paidAt}
                  onChange={(e) => setPaidAt(e.target.value)}
                />
              </label>
            </div>
            <h3 className="section-label">
              {t("Muajt e papaguar · më i vjetri i pari")}
            </h3>
            {loading && (
              <p role="status">{t("Duke kontrolluar muajt e papaguar…")}</p>
            )}
            {invoices.length > 0 && (
              <p className="payment-order-note">
                {t("Mbyllni fillimisht ")}
                {monthLabel(invoices[0].period)}
                {t(
                  ". Për të përfshirë muajin tjetër, mbuloni plotësisht faturat e muajve më të vjetër.",
                )}
              </p>
            )}
            {invoices.map((i) => {
              const balance = amount(
                (cents(i.amount) ?? 0n) - (cents(i.paidAmount) ?? 0n),
              );
              return (
                <div className="allocation-row" key={i.id}>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      disabled={!(i.id in allocations) && blocked(i)}
                      checked={i.id in allocations}
                      onChange={(e) =>
                        setAllocations((previous) => {
                          const next = {
                            ...previous,
                          };
                          if (e.target.checked) next[i.id] = balance;
                          else delete next[i.id];
                          return next;
                        })
                      }
                    />
                    {monthLabel(i.period)} · {i.number}
                    <small>
                      {t("Mbetja: ")}
                      {balance} €
                    </small>
                  </label>
                  {i.id in allocations && (
                    <input
                      ref={i.id === firstAllocatedId ? amountRef : null}
                      aria-label={t("Shuma për ") + i.number}
                      inputMode="decimal"
                      pattern="[0-9]+([.][0-9]{1,2})?"
                      required
                      value={allocations[i.id]}
                      onChange={(e) =>
                        setAllocations({
                          ...allocations,
                          [i.id]: e.target.value,
                        })
                      }
                    />
                  )}
                </div>
              );
            })}
            {studentId && !loading && !error && !invoices.length && (
              <p>{t("Nuk ka fatura të papaguara për këtë nxënës.")}</p>
            )}
            <AttendanceSummary
              key={`${studentId}:${invoices[0]?.period ?? ""}`}
              studentId={studentId}
              initialPeriod={invoices[0]?.period}
              disabled={busy}
            />
            <label className="spaced">
              {t("Shënime")}
              <textarea
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
            <div className="payment-total">
              {t("Totali i pagesës ")}
              <strong>{amount(total)} €</strong>
            </div>
          </fieldset>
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
            <button
              className="primary"
              disabled={busy || loading || invalidOrder || total === 0n}
            >
              {busy ? t("Duke regjistruar…") : t("Regjistro pagesën")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
