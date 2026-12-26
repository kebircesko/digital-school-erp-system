import { programLabel } from "../services/levels";
import DateInput from "./DateInput";
import { t, tm } from "../services/i18n.js";
import CancelRecord from "./CancelRecord";
import RegisteredDate from "./RegisteredDate";
import WhatsAppReminder from "./WhatsAppReminder";
import { useEffect, useId, useRef, useState } from "react";
import { Eye, Printer, Wallet, X } from "lucide-react";
import { useDialog } from "../hooks/useDialog";
import { usePaymentFocus } from "../hooks/usePaymentFocus";
import { api, download } from "../services/api";
import { calendarDay, date, monthLabel } from "../services/format";
import {
  centsMoney as formatCents,
  moneyCents as cents,
  moneyInput,
} from "../services/money.mjs";
import { PaymentEditor } from "./PaymentEditor";
import Lookup from "./Lookup";
import StudentLink from "./StudentLink";
import { presentCount, otherAttendance } from "../services/attendance";
import PaymentDeadline, { useSchoolDay } from "./PaymentDeadline";
import OutstandingMonths from "./OutstandingMonths";
import AttendanceSummary from "./AttendanceSummary";
const money = (value) => `${Number(value).toFixed(2)} €`;
export const invoiceStatuses = {
  get PAID() {
    return t("Paguar");
  },
  get PARTIAL() {
    return t("Pjesërisht paguar");
  },
  get UNPAID() {
    return t("Papaguar");
  },
  get VOID() {
    return t("Anuluar");
  },
};
function PaymentForm({
  invoice,
  day,
  formId,
  saved,
  onBusyChange,
  amount,
  setAmount,
}) {
  const errorRef = useRef(null);
  const amountRef = usePaymentFocus(invoice.id);
  const [paidAt, setPaidAt] = useState(calendarDay),
    [method, setMethod] = useState("CASH"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [key] = useState(crypto.randomUUID());
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  const rest = cents(invoice.balance) - (cents(amount) ?? 0n);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      await api("/payments", {
        method: "POST",
        body: JSON.stringify({
          studentId: invoice.studentId,
          amount,
          method,
          paidAt,
          notes: "",
          idempotencyKey: key,
          allocations: [
            {
              invoiceId: invoice.id,
              amount,
            },
          ],
        }),
      });
      window.dispatchEvent(new Event("billing-updated"));
      saved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  return (
    <form id={formId} className="invoice-payment-form" onSubmit={submit}>
      <h3>{t("Regjistro pagesën")}</h3>
      <fieldset disabled={busy}>
        <div className="pay-month selected">
          <div className="pay-month-head">
            <strong>{monthLabel(invoice.period)}</strong>
            <span>{money(invoice.balance)}</span>
          </div>
          <div className="pay-invoice-line">
            <span>
              {invoice.courseName}
              <small>
                {t("Afati:")} {date(invoice.dueDate)}{" "}
                <PaymentDeadline invoice={invoice} day={day} />
              </small>
              {Number(invoice.paidAmount) > 0 && (
                <small>
                  {t("paguar {0} € nga {1} €", [
                    Number(invoice.paidAmount).toFixed(2),
                    Number(invoice.amount).toFixed(2),
                  ])}
                </small>
              )}
            </span>
            <div className="pay-amount">
              <div>
                <input
                  ref={amountRef}
                  required
                  inputMode="decimal"
                  pattern="[0-9]+([.][0-9]{1,2})?"
                  aria-label={t("Shuma e pagesës EUR")}
                  value={amount}
                  onChange={(e) => setAmount(moneyInput(e.target.value))}
                />
                €
              </div>
              {rest !== 0n && (
                <small className={rest < 0n ? "pay-month-error" : ""}>
                  {rest < 0n
                    ? t("Më shumë se borxhi ({0} €)", [invoice.balance])
                    : t("Mbeten {0} € borxh", [formatCents(rest)])}
                </small>
              )}
            </div>
          </div>
        </div>
        <div className="form-grid spaced">
          <label>
            {t("Mënyra e pagesës")}
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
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
          <summary>{t("Shiko vijueshmërinë")}</summary>
          <AttendanceSummary
            studentId={invoice.studentId}
            courseId={invoice.courseId}
            initialPeriod={invoice.period}
            disabled={busy}
          />
        </details>
      </fieldset>
      {error && (
        <div className="error" role="alert" ref={errorRef}>
          {tm(error)}
        </div>
      )}
    </form>
  );
}
export function InvoiceDialog({
  id: initialId,
  pay = false,
  close,
  saved,
  user,
}) {
  const day = useSchoolDay();
  const paymentFormId = useId();
  const bodyRef = useRef(null);
  const printRef = useRef(null);
  const [id, setId] = useState(initialId);
  const [debts, setDebts] = useState(null);
  const [correcting, setCorrecting] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [several, setSeveral] = useState(false);
  // Pas pagesës ofrohet muaji tjetër i papaguar.
  const [justPaid, setJustPaid] = useState(false);
  const [cancelling, setCancelling] = useState(null);
  const [payAmount, setPayAmount] = useState("");
  // null = shënimi nuk po ndryshohet.
  const [noteDraft, setNoteDraft] = useState(null);
  const [noteBusy, setNoteBusy] = useState(false);
  useDialog(
    close,
    correcting || paymentBusy || noteBusy,
    !several && !cancelling,
  );
  useEffect(() => {
    setId(initialId);
    setPayment(pay);
  }, [initialId, pay]);
  const [invoice, setInvoice] = useState(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
    [payment, setPayment] = useState(pay),
    [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setDebts(null);
    setNoteDraft(null);
    setError("");
    api(`/invoices/${id}`, {
      signal: controller.signal,
    })
      .then(async (value) => {
        if (controller.signal.aborted) return;
        setInvoice(value);
        setPayAmount(value.balance);
        const result = await api(
          `/reports/debts?studentId=${value.studentId}`,
          {
            signal: controller.signal,
          },
        );
        if (!controller.signal.aborted)
          setDebts(
            result.items
              .flatMap((row) => row.invoices)
              .filter((row) => Number(row.amount) > Number(row.paidAmount)),
          );
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [id, revision]);
  useEffect(() => {
    if (!notice || payment) return;
    bodyRef.current?.scrollTo({ top: 0 });
    printRef.current?.focus({ preventScroll: true });
  }, [notice, payment, invoice?.paidAmount]);
  async function saveNote() {
    setNoteBusy(true);
    setError("");
    try {
      const { note } = await api(`/invoices/${id}/note`, {
        method: "PATCH",
        body: JSON.stringify({ note: noteDraft }),
      });
      setInvoice((previous) => ({ ...previous, note }));
      setNoteDraft(null);
      return true;
    } catch (e) {
      setError(e.message);
      bodyRef.current?.scrollTo({ top: 0 });
      return false;
    } finally {
      setNoteBusy(false);
    }
  }
  async function preview(autoPrint = false) {
    // Shënimi i shkruar por i paruajtur duhet të dalë në letër.
    if (noteDraft !== null && !(await saveNote())) return;
    await download(
      `/invoices/${id}/pdf`,
      invoice.number + ".pdf",
      autoPrint ? "print" : true,
    );
  }
  async function correctDeadline() {
    setCorrecting(true);
    setError("");
    try {
      await api(`/invoices/${id}/registration-deadline`, {
        method: "POST",
      });
      window.dispatchEvent(new Event("billing-updated"));
      setRevision((value) => value + 1);
      setNotice(t("Afati u përditësua sipas datës së regjistrimit."));
    } catch (e) {
      setError(e.message);
    } finally {
      setCorrecting(false);
    }
  }
  function openDebt(row) {
    setInvoice(null);
    setNotice("");
    setJustPaid(false);
    setPayment(true);
    setId(row.id);
  }
  const oldest = [...(debts ?? [])].sort(
    (a, b) =>
      a.period.localeCompare(b.period) || a.number.localeCompare(b.number),
  )[0];
  const older = oldest?.period < invoice?.period ? oldest : undefined;
  const next = justPaid && !payment && oldest?.id !== id ? oldest : undefined;
  const canPay =
    payment &&
    debts &&
    !older &&
    invoice?.status !== "VOID" &&
    Number(invoice?.balance) > 0;
  const allocations =
    invoice?.allocations.filter((a) => !a.payment.reversedAt) ?? [];
  function paymentSaved() {
    setPayment(false);
    setJustPaid(true);
    setNotice(t("Pagesa u ruajt. Fatura për printim përmban edhe pagesën."));
    setRevision((v) => v + 1);
    saved?.();
  }
  // Kur e vetmja faturë e papaguar është kjo, lista do ta përsëriste.
  const otherDebts = debts?.some((row) => row.id !== id);
  const debtMonths = new Set(debts?.map((row) => row.period)).size;
  const debtTotal = (debts ?? []).reduce(
    (sum, row) =>
      sum +
      (cents(String(row.amount)) ?? 0n) -
      (cents(String(row.paidAmount)) ?? 0n),
    0n,
  );
  const outstanding = debts && (
    <OutstandingMonths invoices={debts} selectedId={id} open={openDebt} />
  );
  // Pranë pagesës, vetëm kur ka më shumë se një faturë të papaguar.
  const severalButton = debts?.length > 1 && (
    <button
      type="button"
      className="secondary pay-several"
      disabled={correcting || paymentBusy || noteBusy}
      onClick={() => setSeveral(true)}
    >
      {t("Paguaj disa muaj bashkë")}
    </button>
  );
  if (cancelling)
    return (
      <CancelRecord
        path={`/payments/${cancelling.id}/reverse`}
        number={cancelling.number}
        close={() => setCancelling(null)}
        done={() => {
          setCancelling(null);
          setPayment(false);
          setJustPaid(false);
          setNotice(t("Pagesa u anulua. Borxhi u kthye te faturat."));
          setRevision((v) => v + 1);
          saved?.();
        }}
      >
        <p>
          <strong>
            {invoice.studentName} · {money(cancelling.amount)}
          </strong>
        </p>
        <p>{t("Shuma do të hiqet nga faturat; pagesa ruhet në historik.")}</p>
        {Number(cancelling.amount) > Number(cancelling.allocated) && (
          <p className="voided-note">
            {t(
              "Kjo pagesë mbulon edhe fatura të tjera. Anulohet e gjitha, jo vetëm {0} e kësaj fature.",
              [money(cancelling.allocated)],
            )}
          </p>
        )}
      </CancelRecord>
    );
  if (several)
    return (
      <PaymentEditor
        initialStudentId={invoice.studentId}
        initialLabel={invoice.studentName}
        close={() => setSeveral(false)}
        saved={() => {
          setSeveral(false);
          paymentSaved();
        }}
      />
    );
  return (
    <div className="modal-backdrop">
      <section
        className="modal wide invoice-dialog invoice-detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t("Fatura")}
      >
        <div className="modal-heading">
          <div>
            <h2>
              {t("Fatura ")}
              {invoice?.number ?? ""}
            </h2>
            {invoice && (
              <p>
                <StudentLink id={invoice.studentId}>
                  {invoice.studentName}
                </StudentLink>{" "}
                · {monthLabel(invoice.period)}
              </p>
            )}
          </div>
          <button
            aria-label={t("Mbyll faturën")}
            disabled={correcting || paymentBusy}
            onClick={close}
          >
            ×
          </button>
        </div>
        {invoice && (
          <div className="invoice-dialog-toolbar">
            <button className="secondary" onClick={() => preview()}>
              <Eye size={16} />
              {t("Shiko PDF")}
            </button>
            <button
              ref={printRef}
              className="secondary"
              onClick={() => preview(true)}
            >
              <Printer size={16} />
              {t("Printo faturën")}
            </button>
            {invoice.status !== "VOID" &&
              Number(invoice.balance) > 0 &&
              !payment && (
                <button
                  className="primary"
                  onClick={() => {
                    setNotice("");
                    setPayment(true);
                  }}
                >
                  <Wallet size={16} />
                  {t("Regjistro pagesën")}
                </button>
              )}
            {!canPay && severalButton}
            <WhatsAppReminder invoice={invoice} />
            <span className={`invoice-state ${invoice.status.toLowerCase()}`}>
              {invoiceStatuses[invoice.status]}
            </span>
          </div>
        )}
        <div className="invoice-dialog-body" ref={bodyRef}>
          {error && (
            <div className="error" role="alert">
              {tm(error)}
            </div>
          )}
          {notice && (
            <div className="success" role="status">
              {tm(notice)}
            </div>
          )}
          {!invoice ? (
            <p>{t("Duke ngarkuar faturën…")}</p>
          ) : (
            <>
              {canPay ? (
                <PaymentForm
                  key={`${invoice.id}:${invoice.balance}`}
                  invoice={invoice}
                  day={day}
                  formId={paymentFormId}
                  onBusyChange={setPaymentBusy}
                  amount={payAmount}
                  setAmount={setPayAmount}
                  saved={paymentSaved}
                />
              ) : (
                <>
                  {payment && older && (
                    <div className="pay-older-note" role="alert">
                      <p>
                        {t("{0} paguhet pasi të mbyllet {1}.", [
                          monthLabel(invoice.period),
                          monthLabel(older.period),
                        ])}
                      </p>
                      <button
                        type="button"
                        className="primary"
                        autoFocus
                        onClick={() => openDebt(older)}
                      >
                        {t("Paguaj {0}", [monthLabel(older.period)])}
                      </button>
                    </div>
                  )}
                  <div className="invoice-summary">
                    <div>
                      <span>{t("Niveli")}</span>
                      <strong>
                        {invoice.courseName}
                        {invoice.groupName !== invoice.courseName && (
                          <small>{invoice.groupName}</small>
                        )}
                      </strong>
                    </div>
                    <div>
                      <span>{t("Data e faturës")}</span>
                      <strong>
                        <RegisteredDate
                          day={invoice.issuedAt}
                          at={invoice.createdAt}
                        />
                      </strong>
                    </div>
                    <div>
                      <span>{t("Afati i pagesës")}</span>
                      <div className="invoice-due">
                        <strong>{date(invoice.dueDate)}</strong>
                        <PaymentDeadline invoice={invoice} day={day} />
                        {invoice.canUpdateDeadline &&
                          invoice.registrationDueDate !==
                            String(invoice.dueDate).slice(0, 10) && (
                            <button
                              className="text-button deadline-correction"
                              disabled={correcting}
                              onClick={correctDeadline}
                            >
                              {correcting
                                ? t("Duke përditësuar…")
                                : t("Vendos afatin sipas regjistrimit: {0}", [
                                    date(invoice.registrationDueDate),
                                  ])}
                            </button>
                          )}
                      </div>
                    </div>
                    {Number(invoice.discount) > 0 && (
                      <div>
                        <span>{t("Çmimi")}</span>
                        <strong>
                          {money(invoice.subtotal)}
                          <small>
                            {t("Zbritja")}: {money(invoice.discount)}
                          </small>
                        </strong>
                      </div>
                    )}
                  </div>
                  <div className="invoice-balance">
                    <span>
                      {t("Total ")}
                      <strong>{money(invoice.amount)}</strong>
                    </span>
                    <span>
                      {t("Paguar ")}
                      <strong>{money(invoice.paidAmount)}</strong>
                    </span>
                    <span>
                      {t("Mbetja ")}
                      <strong>{money(invoice.balance)}</strong>
                    </span>
                  </div>
                </>
              )}
              {payment && !debts && (
                <p role="status">{t("Duke kontrolluar muajt e papaguar…")}</p>
              )}
              {!canPay && (
                <>
                  {invoice.status !== "VOID" && (
                    <InvoiceNote
                      note={invoice.note}
                      studentNote={invoice.student?.notes}
                      draft={noteDraft}
                      setDraft={setNoteDraft}
                      busy={noteBusy}
                      save={saveNote}
                    />
                  )}
                  <h3 className="section-label">
                    {t("Pagesat e kësaj fature")}
                  </h3>
                  {allocations.length ? (
                    allocations.map((a) => (
                      <div className="profile-row" key={a.id}>
                        <div>
                          <RegisteredDate
                            day={a.payment.paidAt}
                            at={a.payment.createdAt}
                          />
                          <small>
                            {a.payment.method === "CASH"
                              ? t("Para të gatshme")
                              : t("Bankë")}
                            {a.payment.user && ` · ${a.payment.user.name}`}
                          </small>
                        </div>
                        <strong>{money(a.amount)}</strong>
                        {user?.role === "ADMIN" && (
                          <button
                            type="button"
                            className="text-button cancel-payment"
                            disabled={paymentBusy}
                            onClick={() =>
                              setCancelling({
                                ...a.payment,
                                allocated: a.amount,
                              })
                            }
                          >
                            {t("Anulo pagesën")}
                          </button>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="invoice-empty">
                      {t("Ende nuk është regjistruar pagesë.")}
                    </p>
                  )}
                  {!(payment && older) && otherDebts && outstanding}
                </>
              )}
            </>
          )}
        </div>
        <div
          className={
            "modal-actions invoice-dialog-actions" +
            (canPay ? " payment-actions" : "")
          }
        >
          {canPay && (
            <div className="payment-total" aria-live="polite">
              <span>{monthLabel(invoice.period)}</span>
              <strong>{formatCents(cents(payAmount) ?? 0n)} €</strong>
            </div>
          )}
          {canPay && otherDebts && (
            <div className="payment-total total-debt">
              <span>
                {debtMonths > 1
                  ? t("Borxhi gjithsej · {0} muaj", [debtMonths])
                  : t("Borxhi gjithsej")}
              </span>
              <strong>{formatCents(debtTotal)} €</strong>
            </div>
          )}
          {canPay && severalButton}
          <button
            type="button"
            className="secondary"
            disabled={correcting || paymentBusy}
            onClick={canPay ? () => setPayment(false) : close}
          >
            {canPay ? t("Anulo") : t("Mbyll")}
          </button>
          {next && (
            <button
              type="button"
              className="primary"
              disabled={correcting || noteBusy}
              onClick={() => openDebt(next)}
            >
              {t("Paguaj muajin tjetër · {0}", [monthLabel(next.period)])}
            </button>
          )}
          {canPay && (
            <button
              type="submit"
              form={paymentFormId}
              className="primary"
              disabled={
                paymentBusy || (cents(payAmount) ?? 0n) > cents(invoice.balance)
              }
            >
              {paymentBusy ? t("Duke konfirmuar…") : t("Konfirmo pagesën")}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
const NOTE_LIMIT = 500;
// Shënim opsional për prindin, p.sh. pse është çmimi me zbritje; del në printim.
function InvoiceNote({ note, studentNote, draft, setDraft, busy, save }) {
  const fromStudent = studentNote?.trim().slice(0, NOTE_LIMIT);
  if (draft === null)
    return (
      <div className="invoice-note">
        {note && (
          <div className="invoice-note-text">
            <strong>{t("Shënim në faturë")}</strong>
            <p>{note}</p>
          </div>
        )}
        <div className="invoice-note-actions">
          <button
            type="button"
            className="secondary"
            onClick={() => setDraft(note ?? "")}
          >
            {note ? t("Ndrysho shënimin") : t("+ Shto shënim në faturë")}
          </button>
          {!note && fromStudent && (
            <button
              type="button"
              className="text-button"
              title={fromStudent}
              onClick={() => setDraft(fromStudent)}
            >
              {t("Merre nga shënimi i nxënësit")}
            </button>
          )}
        </div>
      </div>
    );
  return (
    <form
      className="invoice-note"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label>
        {t("Shënim në faturë")}
        <textarea
          autoFocus
          rows={3}
          maxLength={NOTE_LIMIT}
          value={draft}
          disabled={busy}
          placeholder={t("P.sh. çmimi me zbritje për motër e vëlla")}
          onChange={(e) => setDraft(e.target.value)}
        />
      </label>
      <small>
        {t("Del në faturën e printuar. Lëre zbrazët nëse s'duhet.")}
      </small>
      <div className="invoice-note-actions">
        <button className="primary" disabled={busy}>
          {busy ? t("Duke ruajtur…") : t("Ruaj shënimin")}
        </button>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => setDraft(null)}
        >
          {t("Anulo")}
        </button>
        {fromStudent && draft !== fromStudent && (
          <button
            type="button"
            className="text-button"
            disabled={busy}
            title={fromStudent}
            onClick={() => setDraft(fromStudent)}
          >
            {t("Merre nga shënimi i nxënësit")}
          </button>
        )}
      </div>
    </form>
  );
}
// Muajt pa faturë si listë: "2026-09"–"2026-11" bëhet tre muaj.
function missingMonths(data, courseId) {
  const months = new Set();
  for (const course of data?.courses ?? [])
    if (!courseId || course.courseId === courseId)
      for (const range of course.ranges)
        for (
          let month = range.from;
          month <= range.to;
          month = nextMonth(month)
        )
          months.add(month);
  return [...months].sort();
}
function nextMonth(period) {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
}
function AbsenceSummary({ row }) {
  const { previous, current } = row.attendance ?? {};
  const months = [
    [t("Muaji paraprak"), row.previousPeriod, previous],
    [t("Muaji i faturës"), row.period, current],
  ].filter(([, , value]) => value);
  if (!months.length) return <span className="muted">{t("Pa të dhëna")}</span>;
  return (
    <strong>
      {months.map(([label, month, value]) => (
        <span key={label}>
          {month ? monthLabel(month) : label}:{" "}
          {t("{0} mungesa (A)", [value.absences])}
          <small>
            {t("{0} prezent nga {1} orë", [
              presentCount(value),
              value.totalLessons,
            ])}
            {otherAttendance(value) ? ` · ${otherAttendance(value)}` : ""}
          </small>
        </span>
      ))}
    </strong>
  );
}
export function NewInvoiceDialog({
  candidate,
  initialStudent,
  initialPeriod,
  initialCourseId,
  close,
  created,
}) {
  const [studentId, setStudentId] = useState(
      candidate?.studentId ?? initialStudent?.id ?? "",
    ),
    [period, setPeriod] = useState(
      candidate?.period ?? initialPeriod ?? calendarDay().slice(0, 7),
    ),
    [rows, setRows] = useState(candidate ? [candidate] : []),
    [existingInvoices, setExistingInvoices] = useState([]),
    [gapState, setGapState] = useState(null),
    [enrollmentId, setEnrollmentId] = useState(candidate?.enrollmentId ?? ""),
    [amount, setAmount] = useState(candidate?.suggestedAmount ?? ""),
    [notes, setNotes] = useState(candidate?.suggestedNotes ?? ""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  useDialog(close, busy);
  useEffect(() => {
    setGapState(null);
    if (!studentId) return;
    const controller = new AbortController();
    api(`/students/${studentId}/history`, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted)
          setGapState({ studentId, data: result.missingInvoices });
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setGapState({ studentId, error: e.message });
      });
    return () => controller.abort();
  }, [studentId]);
  const gaps = gapState?.studentId === studentId ? gapState : null;
  const otherMonths = missingMonths(gaps?.data, initialCourseId).filter(
    (month) => month !== period,
  );
  useEffect(() => {
    setExistingInvoices([]);
    if (!studentId || !period) {
      setRows([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    api(
      `/invoice-review/pending?studentId=${studentId}&period=${period}&limit=200`,
      {
        signal: controller.signal,
      },
    )
      .then(async (data) => {
        const items = initialCourseId
          ? data.items.filter((item) => item.courseId === initialCourseId)
          : data.items;
        const existing = items.length
          ? []
          : (
              await api(
                `/invoices?studentId=${studentId}&period=${period}&limit=200${initialCourseId ? `&courseId=${initialCourseId}` : ""}`,
                { signal: controller.signal },
              )
            ).items;
        if (controller.signal.aborted) return;
        setExistingInvoices(existing);
        setRows(items);
        const row =
          items.find((r) => r.enrollmentId === candidate?.enrollmentId) ??
          items[0];
        setEnrollmentId(row?.enrollmentId ?? "");
        setAmount(row?.suggestedAmount ?? "");
        setNotes(row?.suggestedNotes ?? "");
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setRows([]);
          setError(e.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [studentId, period, candidate?.enrollmentId, initialCourseId]);
  const row = rows.find((r) => r.enrollmentId === enrollmentId);
  async function submit(event) {
    event.preventDefault();
    if (!row) return;
    setBusy(true);
    setError("");
    try {
      const invoice = await api("/invoice-review/approve", {
        method: "POST",
        body: JSON.stringify({
          period,
          enrollmentId: row.enrollmentId,
          amount,
          notes,
          reviewToken: row.reviewToken,
        }),
      });
      window.dispatchEvent(new Event("billing-updated"));
      created(invoice);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <section
        className="modal invoice-dialog new-invoice"
        role="dialog"
        aria-modal="true"
        aria-label={t("Regjistro faturën")}
      >
        <div className="modal-heading">
          <h2>{t("Regjistro faturën")}</h2>
          <button
            disabled={busy}
            aria-label={t("Mbyll faturën")}
            onClick={close}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <form onSubmit={submit}>
          <fieldset disabled={busy}>
            <div className="form-grid">
              <Lookup
                endpoint="/students"
                label={t("Nxënësi")}
                value={studentId}
                initialLabel={
                  candidate?.studentName ??
                  (initialStudent
                    ? `${initialStudent.firstName} ${initialStudent.lastName}`
                    : "")
                }
                onChange={setStudentId}
              />
              <label>
                {t("Muaji i faturës")}
                <input
                  type="month"
                  required
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                />
              </label>
            </div>
            {loading ? (
              <p className="invoice-empty">
                {t("Duke kontrolluar regjistrimin…")}
              </p>
            ) : studentId && !row && existingInvoices.length ? (
              <div className="invoice-empty" role="status">
                <p>{t("Ky nxënës ka faturë për këtë muaj.")}</p>
                {existingInvoices.map((invoice) => (
                  <div key={invoice.id} className="table-toolbar">
                    <span>
                      <strong>{invoice.number}</strong> · {invoice.courseName}
                      {" · "}
                      {money(invoice.amount)} ·{" "}
                      {invoiceStatuses[invoice.status]}
                    </span>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => created(invoice)}
                    >
                      {t("Hap faturën ekzistuese")}
                    </button>
                  </div>
                ))}
              </div>
            ) : studentId && !row && !error ? (
              <p className="invoice-empty">
                {t(
                  "Nuk ka regjistrim për faturim në këtë muaj. Kontrollo regjistrimin në nivel ose pagesën e muajit paraprak.",
                )}
              </p>
            ) : (
              row && (
                <>
                  {row.voidedInvoice && (
                    <p className="voided-note" role="status">
                      {t("E anuluar më parë: {0}{1}", [
                        row.voidedInvoice.number,
                        row.voidedInvoice.reason
                          ? ` · ${row.voidedInvoice.reason}`
                          : "",
                      ])}
                    </p>
                  )}
                  {rows.length > 1 && (
                    <label className="spaced">
                      {t("Niveli")}
                      <select
                        value={enrollmentId}
                        onChange={(e) => {
                          setEnrollmentId(e.target.value);
                          setAmount(
                            rows.find((r) => r.enrollmentId === e.target.value)
                              ?.suggestedAmount ?? "",
                          );
                          setNotes(
                            rows.find((r) => r.enrollmentId === e.target.value)
                              ?.suggestedNotes ?? "",
                          );
                        }}
                      >
                        {rows.map((r) => (
                          <option key={r.enrollmentId} value={r.enrollmentId}>
                            {programLabel(r.courseName, r.groupName)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="invoice-summary">
                    {rows.length === 1 && (
                      <div>
                        <span>{t("Niveli")}</span>
                        <strong>
                          {row.courseName}
                          {row.groupName !== row.courseName && (
                            <small>{row.groupName}</small>
                          )}
                        </strong>
                      </div>
                    )}
                    <div>
                      <span>{t("Afati i pagesës")}</span>
                      <strong>{date(row.dueDate)}</strong>
                    </div>
                    <div>
                      <span>{t("Mungesat")}</span>
                      <AbsenceSummary row={row} />
                    </div>
                    <label className="invoice-amount">
                      <span>
                        {t("Shuma për pagesë")}
                        {Number(amount) !== Number(row.monthlyPrice) && (
                          <small>
                            {t("nga {0}", [money(row.monthlyPrice)])}
                          </small>
                        )}
                      </span>
                      <span className="amount-field">
                        <input
                          autoFocus
                          required
                          aria-label={t("Shuma e faturës EUR")}
                          inputMode="decimal"
                          pattern="[0-9]+([.][0-9]{1,2})?"
                          value={amount}
                          onChange={(e) =>
                            setAmount(moneyInput(e.target.value))
                          }
                        />
                        €
                      </span>
                    </label>
                  </div>
                  {(Number(amount) !==
                    Number(row.defaultAmount ?? row.suggestedAmount) ||
                    Boolean(notes)) && (
                    <label className="spaced">
                      {t("Arsyeja e ndryshimit")}
                      <textarea
                        aria-label={t("Arsyeja e ndryshimit")}
                        required
                        maxLength={500}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder={t("P.sh. zbritje për mungesat")}
                      />
                    </label>
                  )}
                </>
              )
            )}
            {gaps?.error && (
              <p className="error" role="alert">
                {tm(gaps.error)}
              </p>
            )}
            {otherMonths.length > 0 && (
              <div className="other-months">
                <span>{t("Edhe këta muaj janë pa faturë:")}</span>
                {otherMonths.slice(0, 6).map((month) => (
                  <button
                    key={month}
                    type="button"
                    className="secondary"
                    onClick={() => setPeriod(month)}
                  >
                    {monthLabel(month)}
                  </button>
                ))}
                {otherMonths.length > 6 && (
                  <span>+{otherMonths.length - 6}</span>
                )}
              </div>
            )}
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
            <button className="primary" disabled={busy || loading || !row}>
              {busy ? t("Duke ruajtur…") : t("Ruaj faturën")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
