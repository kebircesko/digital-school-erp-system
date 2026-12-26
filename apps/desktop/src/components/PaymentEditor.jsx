import DateInput from "./DateInput";
import { t, tm } from "../services/i18n.js";
import { useState, useEffect } from "react";
import { Eye, Printer, X } from "lucide-react";

import { useDialog } from "../hooks/useDialog";
import { usePaymentFocus } from "../hooks/usePaymentFocus";
import { api, download } from "../services/api";
import Lookup from "./Lookup";

import AttendanceSummary from "./AttendanceSummary";

import { calendarDay, monthLabel } from "../services/format";
import {
  centsMoney as amount,
  moneyCents as cents,
  moneyInput,
} from "../services/money.mjs";

// Shuma e dhënë mbulon muajt me radhë, nga më i vjetri.
function spread(rows, total) {
  const result = {};
  let rest = total;
  for (const row of rows) {
    if (rest <= 0n) break;
    const balance = cents(row.amount) - cents(row.paidAmount);
    const part = rest < balance ? rest : balance;
    result[row.id] = amount(part);
    rest -= part;
  }
  return result;
}
export function PaymentEditor({
  close,
  saved,
  initialStudentId = "",
  initialLabel = "",
  initialAmount = null,
  initialMethod = null,
  initialDate = null,
}) {
  const [studentId, setStudentId] = useState(initialStudentId),
    [invoices, setInvoices] = useState([]),
    [allocations, setAllocations] = useState({}),
    [method, setMethod] = useState(initialMethod ?? "CASH"),
    [paidAt, setPaidAt] = useState(initialDate ?? calendarDay),
    [notes, setNotes] = useState(""),
    [key] = useState(crypto.randomUUID()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  const firstAllocatedId = invoices.find((row) => row.id in allocations)?.id;
  const amountRef = usePaymentFocus(firstAllocatedId);
  // Pas ruajtjes dritarja mbetet hapur, që fatura të shtypet menjëherë.
  const [done, setDone] = useState(null);
  const finish = () => (done ? saved(done.payment) : close());
  useDialog(finish, busy);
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
          if (initialAmount && studentId === initialStudentId)
            setAllocations(spread(rows, cents(initialAmount)));
          else if (rows.length)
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
  }, [studentId, initialStudentId, initialAmount]);
  const total = Object.values(allocations).reduce(
    (sum, a) => sum + (cents(a) ?? 0n),
    0n,
  );
  const left = (invoice) => cents(invoice.amount) - cents(invoice.paidAmount);
  const paying = (invoice) => cents(allocations[invoice.id] ?? "0") ?? 0n;
  const months = [...new Set(invoices.map((row) => row.period))].map(
    (period) => {
      const rows = invoices.filter((row) => row.period === period);
      return {
        period,
        rows,
        balance: rows.reduce((sum, row) => sum + left(row), 0n),
        selected: rows.some((row) => row.id in allocations),
        // Muaji i parë më i vjetër që nuk mbulohet plotësisht nga kjo pagesë.
        waitsFor: invoices.find(
          (older) => older.period < period && paying(older) < left(older),
        )?.period,
      };
    },
  );
  const selectedMonths = months.filter((month) => month.selected);
  const debt = months.reduce((sum, month) => sum + month.balance, 0n);
  const invalidOrder = months.some((month) => month.selected && month.waitsFor);
  const tooMuch = invoices.some((invoice) => paying(invoice) > left(invoice));
  const fill = (rows) =>
    Object.fromEntries(rows.map((row) => [row.id, amount(left(row))]));
  function toggleMonth(month, checked) {
    // Heqja e një muaji heq edhe muajt pas tij, se paguhen me radhë.
    setAllocations((previous) =>
      checked
        ? { ...previous, ...fill(month.rows) }
        : Object.fromEntries(
            Object.entries(previous).filter(
              ([id]) =>
                invoices.find((row) => row.id === id).period < month.period,
            ),
          ),
    );
  }
  function toggleInvoice(invoice, checked) {
    setAllocations((previous) => {
      const next = { ...previous };
      if (checked) next[invoice.id] = amount(left(invoice));
      else delete next[invoice.id];
      return next;
    });
  }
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
      setDone({
        payment,
        invoices: invoices.filter((row) => row.id in allocations),
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const firstBlocked = months.find((month) => month.waitsFor);
  const invoiceInfo = (invoice) => (
    <small>
      {invoice.courseName} · {invoice.number}
      {cents(invoice.paidAmount) > 0n &&
        " · " +
          t("paguar {0} € nga {1} €", [
            amount(cents(invoice.paidAmount)),
            amount(cents(invoice.amount)),
          ])}
    </small>
  );
  const amountField = (invoice) => {
    const rest = left(invoice) - paying(invoice);
    return (
      <div className="pay-field">
        <span className="amount-field">
          <input
            ref={invoice.id === firstAllocatedId ? amountRef : null}
            aria-label={t("Shuma për {0}", [invoice.number])}
            inputMode="decimal"
            pattern="[0-9]+([.][0-9]{1,2})?"
            required
            value={allocations[invoice.id]}
            onChange={(e) =>
              setAllocations({
                ...allocations,
                [invoice.id]: moneyInput(e.target.value),
              })
            }
          />
          €
        </span>
        {rest !== 0n && (
          <small className={rest < 0n ? "pay-error" : ""}>
            {rest < 0n
              ? t("Më shumë se borxhi ({0} €)", [amount(left(invoice))])
              : t("Mbeten {0} € borxh", [amount(rest)])}
          </small>
        )}
      </div>
    );
  };
  if (done)
    return (
      <div className="modal-backdrop">
        <section
          className="modal payment-editor payment-done"
          role="dialog"
          aria-modal="true"
          aria-label={t("Pagesa u ruajt.")}
        >
          <div className="modal-heading">
            <h2>{t("Pagesa u ruajt.")}</h2>
            <button aria-label={t("Mbyll")} onClick={finish}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="success" role="status">
            {done.invoices[0].studentName} · {amount(total)} €
          </div>
          {done.invoices.map((row, index) => {
            const pdf = (mode) =>
              download(`/invoices/${row.id}/pdf`, `${row.number}.pdf`, mode);
            return (
              <div className="pay-invoice-line" key={row.id}>
                <span>
                  <strong>{monthLabel(row.period)}</strong>
                  <small>{row.number}</small>
                </span>
                <div className="button-row">
                  <button
                    type="button"
                    className="secondary"
                    aria-label={t("Shiko PDF për {0}", [row.number])}
                    onClick={() => pdf(true)}
                  >
                    <Eye size={16} aria-hidden="true" />
                    {t("Shiko PDF")}
                  </button>
                  <button
                    type="button"
                    className="primary"
                    autoFocus={index === 0}
                    aria-label={t("Printo faturën {0}", [row.number])}
                    onClick={() => pdf("print")}
                  >
                    <Printer size={16} aria-hidden="true" />
                    {t("Printo faturën")}
                  </button>
                </div>
              </div>
            );
          })}
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={finish}>
              {t("Mbyll")}
            </button>
          </div>
        </section>
      </div>
    );
  return (
    <div className="modal-backdrop">
      <section
        className="modal payment-editor"
        role="dialog"
        aria-modal="true"
        aria-label={t("Regjistro pagesë")}
      >
        <div className="modal-heading">
          <h2>{t("Regjistro pagesë")}</h2>
          <button aria-label={t("Mbyll")} disabled={busy} onClick={close}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <Lookup
              endpoint="/students"
              label={t("Nxënësi")}
              initialLabel={initialLabel}
              value={studentId}
              onChange={setStudentId}
            />
            {loading && (
              <p role="status" className="spaced">
                {t("Duke kontrolluar muajt e papaguar…")}
              </p>
            )}
            {!studentId && (
              <p className="payment-hint">
                {t("Zgjidhni nxënësin për t'i parë muajt e papaguar.")}
              </p>
            )}
            {studentId && !loading && !error && !invoices.length && (
              <p className="payment-hint">
                {t("Nuk ka fatura të papaguara për këtë nxënës.")}
              </p>
            )}
            {months.length > 0 && (
              <section
                className="payment-months"
                aria-label={t("Cilët muaj po paguhen?")}
              >
                <div className="payment-months-heading">
                  <div>
                    <h3>{t("Cilët muaj po paguhen?")}</h3>
                    <p>{t("Borxhi gjithsej: {0} €", [amount(debt)])}</p>
                  </div>
                  {months.length > 1 && (
                    <button
                      type="button"
                      className="secondary"
                      disabled={total === debt && !invalidOrder && !tooMuch}
                      onClick={() => setAllocations(fill(invoices))}
                    >
                      {t("Paguaj të gjithë muajt")}
                    </button>
                  )}
                </div>
                <div className="pay-list">
                  {months.map((month) => {
                    const single = month.rows.length === 1;
                    return (
                      <div key={month.period} className="allocation-row">
                        <div className="pay-row">
                          <label>
                            <input
                              type="checkbox"
                              checked={month.selected}
                              disabled={
                                !month.selected && Boolean(month.waitsFor)
                              }
                              onChange={(e) =>
                                toggleMonth(month, e.target.checked)
                              }
                            />
                            <span>
                              <strong>{monthLabel(month.period)}</strong>
                              {single && invoiceInfo(month.rows[0])}
                            </span>
                          </label>
                          {single && month.selected ? (
                            amountField(month.rows[0])
                          ) : (
                            <b>{amount(month.balance)} €</b>
                          )}
                        </div>
                        {/* Arsyeja shkruhet vetëm te muaji i parë i bllokuar. */}
                        {month.waitsFor &&
                          (month.selected || month === firstBlocked) && (
                            <p className={month.selected ? "pay-error" : ""}>
                              {t("Së pari duhet paguar plotësisht {0}.", [
                                monthLabel(month.waitsFor),
                              ])}
                            </p>
                          )}
                        {!single &&
                          month.selected &&
                          month.rows.map((i) => (
                            <div className="pay-row pay-sub-row" key={i.id}>
                              <label>
                                <input
                                  type="checkbox"
                                  checked={i.id in allocations}
                                  onChange={(e) =>
                                    toggleInvoice(i, e.target.checked)
                                  }
                                />
                                <span>{invoiceInfo(i)}</span>
                              </label>
                              {i.id in allocations ? (
                                amountField(i)
                              ) : (
                                <span>{amount(left(i))} €</span>
                              )}
                            </div>
                          ))}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
            {invoices.length > 0 && (
              <>
                <div className="form-grid spaced">
                  <label>
                    {t("Mënyra e pagesës")}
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
                      max={calendarDay()}
                      value={paidAt}
                      onChange={(e) => setPaidAt(e.target.value)}
                    />
                  </label>
                </div>
                <details className="payment-extra">
                  <summary>{t("Shto shënim")}</summary>
                  <textarea
                    aria-label={t("Shënime")}
                    rows={2}
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </details>
                <details className="payment-extra">
                  <summary>{t("Shiko vijueshmërinë")}</summary>
                  <AttendanceSummary
                    key={`${studentId}:${invoices[0]?.period ?? ""}`}
                    studentId={studentId}
                    initialPeriod={invoices[0]?.period}
                    disabled={busy}
                  />
                </details>
              </>
            )}
          </fieldset>
          {error && (
            <div className="error" role="alert">
              {tm(error)}
            </div>
          )}
          <div className="modal-actions payment-actions">
            <div className="payment-total" aria-live="polite">
              <span>
                {selectedMonths.length
                  ? selectedMonths.map((m) => monthLabel(m.period)).join(", ")
                  : t("Asnjë muaj i zgjedhur")}
              </span>
              <strong>{amount(total)} €</strong>
            </div>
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
              disabled={
                busy || loading || invalidOrder || tooMuch || total === 0n
              }
            >
              {busy ? t("Duke regjistruar…") : t("Regjistro pagesën")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
