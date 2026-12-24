import { useState } from "react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import { useDialog } from "../hooks/useDialog";

export default function StudentNoteDialog({ student, close, saved }) {
  const [notes, setNotes] = useState(student.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useDialog(close, busy);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api(`/students/${student.id}/notes`, {
        method: "PATCH",
        body: JSON.stringify({ notes, version: student.version }),
      });
      window.dispatchEvent(new Event("student-updated"));
      saved(result);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <section
        className="modal small"
        role="dialog"
        aria-modal="true"
        aria-label={t("Shënim")}
      >
        <h2>{t("Shënim")}</h2>
        <p>
          <strong>
            {student.firstName} {student.lastName}
          </strong>
        </p>
        <form onSubmit={submit}>
          <label>
            {t("Shënim")}
            <textarea
              autoFocus
              rows={5}
              maxLength={2000}
              value={notes}
              disabled={busy}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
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
              {busy ? t("Duke ruajtur…") : t("Ruaj")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
