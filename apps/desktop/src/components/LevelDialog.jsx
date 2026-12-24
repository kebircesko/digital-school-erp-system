import { useState } from "react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import { useDialog } from "../hooks/useDialog";
import LevelSelect from "./LevelSelect";

export default function LevelDialog({ enrollment, name, close, saved }) {
  const [groupId, setGroupId] = useState(enrollment.groupId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useDialog(close, busy);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/enrollments/${enrollment.id}/level`, {
        method: "PATCH",
        body: JSON.stringify({ groupId, version: enrollment.version }),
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
        aria-label={t("Ndërro nivelin")}
      >
        <h2>{t("Ndërro nivelin")}</h2>
        <p>
          <strong>{name}</strong>
        </p>
        <form onSubmit={submit}>
          <LevelSelect required value={groupId} onChange={setGroupId} />
          <p className="muted">
            {t("Çmimi, zbritja, faturat dhe pagesat mbeten njësoj.")}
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
            <button
              className="primary"
              disabled={busy || !groupId || groupId === enrollment.groupId}
            >
              {busy ? t("Duke ruajtur…") : t("Ruaj")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
