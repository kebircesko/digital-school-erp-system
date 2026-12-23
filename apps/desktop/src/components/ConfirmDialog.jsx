import { useState } from "react";
import { t, tm } from "../services/i18n.js";
import { useDialog } from "../hooks/useDialog";
// Pyetje para një veprimi. Gabimi shfaqet këtu, pa e mbyllur dritaren.
export default function ConfirmDialog({
  title,
  children,
  label,
  danger = false,
  run,
  close,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useDialog(close, busy);
  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await run();
      close();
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
        aria-label={title}
      >
        <h2>{title}</h2>
        {children}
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
            type="button"
            className={danger ? "danger" : "primary"}
            disabled={busy}
            onClick={confirm}
          >
            {busy ? t("Duke punuar…") : label}
          </button>
        </div>
      </section>
    </div>
  );
}
