import { t, tm } from "../services/i18n.js";
import { useState } from "react";
import { useDialog } from "../hooks/useDialog";
import { api } from "../services/api";
// Anulimi i një fature ose pagese; të dyja kërkojnë arsyen dhe ruhen në historik.
export default function CancelRecord({ path, number, close, done, children }) {
  const [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useDialog(close, busy);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(path, { method: "POST", body: JSON.stringify({ reason }) });
      done();
      window.dispatchEvent(new Event("billing-updated"));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <section className="modal small" role="dialog" aria-modal="true">
        <h2>{t("Anulo {0}", [number])}</h2>
        {children}
        <form onSubmit={submit}>
          <label className="spaced">
            {t("Arsyeja")}
            <textarea
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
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
              {t("Mbyll")}
            </button>
            <button className="danger" disabled={busy || !reason.trim()}>
              {t("Konfirmo anulimin")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
