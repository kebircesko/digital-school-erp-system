import { t, tm } from "../services/i18n.js";
import { useRef, useState } from "react";
import { api } from "../services/api";
import { calendarDay, date, monthLabel } from "../services/format";
import { moneyInput } from "../services/money.mjs";
import { presentCount } from "../services/attendance";
import { useDialog } from "../hooks/useDialog";
import StudentLink from "./StudentLink";
import SortableHeader from "./SortableHeader";
const cents = (value) =>
  /^\d+(\.\d{1,2})?$/.test(String(value))
    ? Math.round(Number(value) * 100)
    : NaN;
const euro = (value) => `${(value / 100).toFixed(2)} €`;
export function AttendanceCell({ row }) {
  const attendance =
    row.period > calendarDay().slice(0, 7)
      ? row.attendance.previous
      : (row.attendance.current ?? row.attendance.previous);
  if (!attendance)
    return (
      <span className="attendance-missing">
        {t("Pa të dhëna të vijueshmërisë")}
      </span>
    );
  return (
    <>
      <strong
        className={`batch-absence-count${attendance.absences ? " has-absences" : ""}`}
      >
        {t("{0} mungesa (A)", [attendance.absences])}
      </strong>
      <small>
        {monthLabel(attendance.period)} ·{" "}
        {t("{0} prezent nga {1} orë", [
          presentCount(attendance),
          attendance.totalLessons,
        ])}
        {attendance.excusedAbsences > 0 &&
          ` · ${t("{0} me arsye", [attendance.excusedAbsences])}`}
      </small>
    </>
  );
}
function ConfirmBatch({ rows, close, finished }) {
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState(null);
  const [progress, setProgress] = useState(0);
  const submitting = useRef(false);
  useDialog(() => {
    if (results) finished(results);
    else close();
  }, busy);
  async function submit() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    const outcome = [];
    for (const row of rows) {
      try {
        await api("/invoice-review/approve", {
          method: "POST",
          body: JSON.stringify({
            enrollmentId: row.enrollmentId,
            period: row.period,
            amount: row.amount,
            notes: row.notes,
            reviewToken: row.reviewToken,
          }),
        });
        outcome.push({
          name: row.studentName,
          ok: true,
        });
      } catch (e) {
        outcome.push({
          name: row.studentName,
          ok: false,
          message: e.message,
        });
      }
      setProgress(outcome.length);
    }
    setResults(outcome);
    setBusy(false);
  }
  return (
    <div className="modal-backdrop">
      <section
        className="modal wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-title"
      >
        <h2 id="batch-title">{t("Konfirmo faturat e zgjedhura")}</h2>
        {results ? (
          <>
            <p role="status">
              {t("U regjistruan {0} nga {1} fatura.", [
                results.filter((r) => r.ok).length,
                rows.length,
              ])}
            </p>
            {results
              .filter((r) => !r.ok)
              .map((r, i) => (
                <p className="error" key={i}>
                  {r.name}: {tm(r.message)}
                  {t(
                    " Kontrolloni listën pas rifreskimit para se të provoni sërish.",
                  )}
                </p>
              ))}
            <div className="modal-actions">
              <button className="primary" onClick={() => finished(results)}>
                {t("Përfundo")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p>
              {t("{0} fatura për {1} · Totali:", [
                rows.length,
                monthLabel(rows[0].period),
              ])}{" "}
              <strong>
                {euro(rows.reduce((sum, row) => sum + cents(row.amount), 0))}
              </strong>
            </p>
            <p>
              {t(
                "Kontrolloni shumat. Faturat regjistrohen si detyrim; pagesën e regjistroni kur e pranoni.",
              )}
            </p>
            <div className="table-scroll batch-confirm-table">
              <table>
                <thead>
                  <tr>
                    <th>{t("Nxënësi / Grupi")}</th>
                    <th>{t("Zbritja")}</th>
                    <th>{t("Shuma")}</th>
                    <th>{t("Afati")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.enrollmentId}>
                      <td>
                        {row.studentName}
                        <small>{row.groupName}</small>
                        {row.notes && <small>{row.notes}</small>}
                      </td>
                      <td>
                        {euro(cents(row.monthlyPrice) - cents(row.amount))}
                      </td>
                      <td>{row.amount} €</td>
                      <td>{date(row.dueDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {busy && (
              <p role="status" className="batch-progress">
                {t("Duke regjistruar… {0} / {1}", [progress, rows.length])}
                <progress value={progress} max={rows.length} />
              </p>
            )}
            <div className="modal-actions">
              <button className="secondary" disabled={busy} onClick={close}>
                {t("Kthehu te kontrolli")}
              </button>
              <button className="primary" disabled={busy} onClick={submit}>
                {busy ? t("Duke regjistruar…") : t("Konfirmo regjistrimin")}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
export default function BatchInvoices({
  period,
  draftCache,
  selectionCache,
  rows,
  sort,
  onSort,
  activeChanged,
  priceSaved,
  finished,
}) {
  const [selected, setSelected] = useState(
    () => selectionCache.current[period] ?? [],
  );
  // Zgjedhja ruhet edhe kur lista filtrohet ose rifreskohet.
  function choose(ids) {
    selectionCache.current[period] = ids;
    setSelected(ids);
  }
  const [drafts, setDrafts] = useState(() => draftCache.current[period] ?? {});
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [saving, setSaving] = useState(null);
  const chosen = new Set(selected);
  const selectedRows = rows.filter((r) => chosen.has(r.enrollmentId));
  const selectedTotal = selectedRows.reduce(
    (sum, row) => sum + cents(row.monthlyPrice) - cents(draft(row).discount),
    0,
  );
  // Muajt me faturë të anuluar zgjidhen vetëm një nga një, që të mos rilëshohen pa dashje.
  const bulkRows = rows.filter((r) => !r.voidedInvoice);
  const allSelected =
    bulkRows.length > 0 && bulkRows.every((r) => chosen.has(r.enrollmentId));
  function priceBasis(row) {
    return JSON.stringify([
      row.monthlyPrice,
      row.defaultAmount,
      row.suggestedAmount,
      row.suggestedNotes ?? "",
      row.priceDraft?.version ?? null,
    ]);
  }
  function draft(row) {
    const cached = drafts[row.enrollmentId];
    return (
      (cached?.priceBasis === priceBasis(row) ? cached : null) ?? {
        amount: row.suggestedAmount,
        discount: (
          (cents(row.monthlyPrice) - cents(row.suggestedAmount)) /
          100
        ).toFixed(2),
        notes: row.suggestedNotes ?? "",
      }
    );
  }
  function change(row, field, value) {
    setError("");
    const edit = {
      ...draft(row),
      [field]: value,
      edited: field,
      priceBasis: priceBasis(row),
    };
    if (field === "amount")
      edit.discount = Number.isSafeInteger(cents(value))
        ? ((cents(row.monthlyPrice) - cents(value)) / 100).toFixed(2)
        : "";
    if (field === "discount")
      edit.amount = Number.isSafeInteger(cents(value))
        ? ((cents(row.monthlyPrice) - cents(value)) / 100).toFixed(2)
        : "";
    const next = {
      ...drafts,
      [row.enrollmentId]: edit,
    };
    draftCache.current[period] = next;
    setDrafts(next);
  }
  function validate(row) {
    const edit = draft(row),
      discount = cents(edit.discount),
      price = cents(row.monthlyPrice);
    const enteredAmount = cents(edit.amount);
    if (
      edit.edited !== "discount" &&
      (!Number.isSafeInteger(enteredAmount) || enteredAmount > price)
    ) {
      setError(
        t(
          "{0}: shuma e faturës duhet të jetë nga 0 deri në {1} €, me deri dy shifra pas pikës.",
          [row.studentName, row.monthlyPrice],
        ),
      );
      return null;
    }
    if (!Number.isSafeInteger(discount) || discount < 0 || discount > price) {
      setError(
        t(
          "{0}: zbritja duhet të jetë nga 0 deri në {1} €, me deri dy shifra pas pikës.",
          [row.studentName, row.monthlyPrice],
        ),
      );
      return null;
    }
    const amount = ((price - discount) / 100).toFixed(2);
    if (
      amount !== (row.defaultAmount ?? row.suggestedAmount) &&
      !edit.notes.trim()
    ) {
      setError(
        t("{0}: shkruani arsyen e zbritjes ose ndryshimit të shumës.", [
          row.studentName,
        ]),
      );
      return null;
    }
    return {
      ...row,
      amount,
      notes: edit.notes.trim(),
    };
  }
  async function savePrice(row) {
    if (saving) return;
    setError("");
    const value = validate(row);
    if (!value) return;
    setSaving(row.enrollmentId);
    activeChanged(true);
    try {
      const updated = await api("/invoice-review/price", {
        method: "POST",
        body: JSON.stringify({
          enrollmentId: row.enrollmentId,
          period: row.period,
          amount: value.amount,
          notes: value.notes,
          reviewToken: row.reviewToken,
        }),
      });
      const next = { ...drafts };
      delete next[row.enrollmentId];
      draftCache.current[period] = next;
      setDrafts(next);
      priceSaved(updated);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(null);
      activeChanged(false);
    }
  }
  function prepare(rowsToPrepare = selectedRows) {
    setError("");
    const batch = [];
    // Ndalet te rreshti i parë me gabim, që mesazhi t'i përgjigjet atij.
    for (const row of rowsToPrepare) {
      const value = validate(row);
      if (!value) {
        document
          .getElementById(`batch-${row.enrollmentId}`)
          ?.scrollIntoView({ block: "center" });
        return;
      }
      batch.push(value);
    }
    if (!batch.length) return;
    setConfirm(batch);
    activeChanged(true);
  }
  function close() {
    setConfirm(null);
    activeChanged(false);
  }
  return (
    <>
      <div className="batch-invoice-actions">
        <label>
          <input
            type="checkbox"
            checked={allSelected}
            disabled={!bulkRows.length}
            onChange={(e) => {
              const visible = new Set(rows.map((r) => r.enrollmentId));
              choose([
                ...selected.filter((id) => !visible.has(id)),
                ...(e.target.checked
                  ? bulkRows.map((r) => r.enrollmentId)
                  : []),
              ]);
            }}
          />{" "}
          {t("Zgjidh të gjithë ({0})", [bulkRows.length])}
        </label>
        <span aria-live="polite">
          {selectedRows.length > 0 && (
            <>
              {t("{0} të zgjedhur ·", [selectedRows.length])}{" "}
              <strong>
                {Number.isFinite(selectedTotal) && selectedTotal >= 0
                  ? euro(selectedTotal)
                  : t("Kontrolloni zbritjet")}
              </strong>
            </>
          )}
        </span>
        <button
          className="primary"
          disabled={!selectedRows.length || Boolean(saving)}
          onClick={() => prepare()}
        >
          {t("Regjistro faturat e zgjedhura")}
        </button>
        {error && (
          <div className="error" role="alert">
            {tm(error)}
          </div>
        )}
      </div>
      <div className="table-scroll">
        <table className="batch-invoice-table">
          <colgroup>
            <col className="batch-col-select" />
            <col />
            <col className="batch-col-attendance" />
            <col className="batch-col-price" />
            <col className="batch-col-action" />
          </colgroup>
          <thead>
            <tr>
              <th aria-label={t("Zgjidh")}></th>
              {[
                ["studentName", "Nxënësi"],
                ["absences", "Mungesat"],
                ["suggestedAmount", "Shuma e faturës"],
              ].map(([key, label]) => (
                <SortableHeader
                  key={key}
                  column={key}
                  label={t(label)}
                  sort={sort}
                  onSort={onSort}
                />
              ))}
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const edit = draft(row),
                amount = cents(row.monthlyPrice) - cents(edit.discount);
              const discounted = cents(edit.discount) > 0;
              const unsaved =
                amount !== cents(row.suggestedAmount) ||
                edit.notes !== (row.suggestedNotes ?? "");
              return (
                <tr
                  key={row.enrollmentId}
                  id={`batch-${row.enrollmentId}`}
                  className={
                    chosen.has(row.enrollmentId) ? "selected" : undefined
                  }
                >
                  <td className="batch-select-cell">
                    <input
                      type="checkbox"
                      aria-label={t("Zgjidh {0}", [row.studentName])}
                      checked={chosen.has(row.enrollmentId)}
                      onChange={(e) =>
                        choose(
                          e.target.checked
                            ? [...selected, row.enrollmentId]
                            : selected.filter((id) => id !== row.enrollmentId),
                        )
                      }
                    />
                  </td>
                  <td className="batch-student-cell">
                    <StudentLink id={row.studentId}>
                      <strong>{row.studentName}</strong>
                    </StudentLink>
                    <small>
                      {row.courseName} · {row.groupName}
                    </small>
                    {row.voidedInvoice && (
                      <small className="voided-note">
                        {t("E anuluar më parë: {0}{1}", [
                          row.voidedInvoice.number,
                          row.voidedInvoice.reason
                            ? ` · ${row.voidedInvoice.reason}`
                            : "",
                        ])}
                      </small>
                    )}
                  </td>
                  <td className="batch-attendance-cell">
                    <AttendanceCell row={row} />
                  </td>
                  <td className="batch-pricing-cell">
                    <div className="batch-price">
                      <input
                        aria-label={t("Çmimi për {0}", [row.studentName])}
                        inputMode="decimal"
                        value={edit.amount}
                        disabled={Boolean(saving)}
                        onChange={(e) =>
                          change(row, "amount", moneyInput(e.target.value))
                        }
                      />
                      <span>€</span>
                      {discounted && (
                        <small>
                          {t("nga {0}", [euro(cents(row.monthlyPrice))])}
                        </small>
                      )}
                    </div>
                    {(amount !==
                      cents(row.defaultAmount ?? row.suggestedAmount) ||
                      edit.notes) && (
                      <input
                        className="batch-reason"
                        aria-label={t("Arsyeja për {0}", [row.studentName])}
                        maxLength={500}
                        disabled={Boolean(saving)}
                        value={edit.notes}
                        placeholder={t("Arsyeja, p.sh. zbritje për mungesat")}
                        onChange={(e) => change(row, "notes", e.target.value)}
                      />
                    )}
                    <details className="batch-row-details">
                      <summary
                        aria-label={t("Ndrysho çmimin për {0}", [
                          row.studentName,
                        ])}
                      >
                        {t("Zbritje dhe detaje")}
                      </summary>
                      <label>
                        {t("Zbritja (€)")}
                        <input
                          aria-label={t("Zbritja për {0}", [row.studentName])}
                          inputMode="decimal"
                          disabled={Boolean(saving)}
                          value={edit.discount}
                          onChange={(e) =>
                            change(row, "discount", moneyInput(e.target.value))
                          }
                        />
                      </label>
                      <small>
                        {t("Çmimi mujor ")}
                        {row.monthlyPrice} € · {t("Afati: ")}
                        {date(row.dueDate)}
                        {row.instructorName &&
                          ` · ${t("Instruktori: ")}${row.instructorName}`}
                      </small>
                      <button
                        className="secondary batch-save-price"
                        disabled={Boolean(saving)}
                        title={t(
                          "Vlen vetëm për {0}. Fatura regjistrohet më vonë.",
                          [monthLabel(row.period)],
                        )}
                        onClick={() => savePrice(row)}
                      >
                        {saving === row.enrollmentId
                          ? t("Duke ruajtur…")
                          : t("Ruaj çmimin për këtë muaj")}
                      </button>
                    </details>
                    {row.priceDraft && !unsaved && (
                      <small className="batch-price-saved" role="status">
                        {t("I ruajtur: {0} € për {1}", [
                          row.priceDraft.amount,
                          monthLabel(row.period),
                        ])}
                      </small>
                    )}
                  </td>
                  <td className="batch-action-cell">
                    <button
                      className="secondary batch-register-single"
                      disabled={Boolean(saving)}
                      onClick={() => prepare([row])}
                    >
                      {t("Regjistro faturën")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {confirm && (
        <ConfirmBatch
          rows={confirm}
          close={close}
          finished={(results) => {
            setConfirm(null);
            finished(results);
          }}
        />
      )}
    </>
  );
}
