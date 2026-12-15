import { useEffect, useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";
import { t } from "../services/i18n.js";
import { useDialog } from "../hooks/useDialog";

export default function DesktopUpdates() {
  const [state, setState] = useState(null);
  const [open, setOpen] = useState(false);
  useDialog(() => setOpen(false), state?.status === "installing", open);
  useEffect(() => {
    if (!window.desktop?.updateStatus) return;
    let active = true;
    const receive = (value) => {
      if (active) setState(value);
    };
    const unsubscribe = window.desktop.onUpdate(receive);
    window.desktop
      .updateStatus()
      .then(receive)
      .catch(() => {});
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  if (!state) return null;
  const ready = state.status === "downloaded";
  const busy = ["checking", "downloading", "installing"].includes(state.status);
  const status = {
    idle: t("Kontrolloni nëse ka një version më të ri."),
    checking: t("Duke kontrolluar përditësimet…"),
    downloading: t("Duke shkarkuar versionin {0} · {1}%", [
      state.availableVersion ?? "",
      state.percent,
    ]),
    downloaded: t("Versioni {0} është gati për instalim.", [
      state.availableVersion,
    ]),
    installing: t("Duke rinisur aplikacionin…"),
    "up-to-date": t("E keni versionin më të fundit."),
    error: t(
      "Përditësimi dështoi. Kontrolloni internetin dhe provoni përsëri.",
    ),
    disabled:
      state.reason === "development"
        ? t("Përditësimet automatike aktivizohen në aplikacionin e instaluar.")
        : state.reason === "unsupported"
          ? t(
              "Në Linux hapeni aplikacionin nga skedari AppImage për përditësime automatike.",
            )
          : t("Burimi i përditësimeve nuk është konfiguruar në këtë instalim."),
  }[state.status];
  async function perform(action) {
    try {
      setState(await window.desktop[action]());
    } catch {
      setState((previous) => ({ ...previous, status: "error" }));
    }
  }
  return (
    <>
      <button
        className={`secondary desktop-update-button${ready ? " update-ready" : ""}`}
        onClick={() => setOpen(true)}
        title={t("Versioni i instaluar: {0}", [state.version])}
      >
        <Download size={16} />
        <span className="label-text">
          {ready ? t("Version i ri") : t("Përditësimet")}
        </span>
      </button>
      {open && (
        <div className="modal-backdrop">
          <section
            className="modal small desktop-updates"
            role="dialog"
            aria-modal="true"
            aria-labelledby="desktop-updates-title"
          >
            <div className="modal-heading">
              <h2 id="desktop-updates-title">
                {t("Përditësimet e aplikacionit")}
              </h2>
              <button
                aria-label={t("Mbyll")}
                disabled={state.status === "installing"}
                onClick={() => setOpen(false)}
              >
                <X size={20} />
              </button>
            </div>
            <p>{t("Versioni i instaluar: {0}", [state.version])}</p>
            <p role="status">{status}</p>
            {state.status === "downloading" && (
              <progress
                aria-label={t("Shkarkimi i përditësimit")}
                value={state.percent}
                max="100"
              />
            )}
            {ready && (
              <p>
                {t(
                  "Ruani ndryshimet para rinisjes. Aplikacioni do të mbyllet për ta instaluar përditësimin.",
                )}
              </p>
            )}
            <div className="modal-actions">
              {ready ? (
                <button
                  className="primary"
                  onClick={() => perform("installUpdate")}
                >
                  <RefreshCw size={16} />
                  {t("Rinis dhe përditëso")}
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={busy || state.status === "disabled"}
                  onClick={() => perform("checkForUpdates")}
                >
                  <RefreshCw size={16} />
                  {t("Kontrollo përditësimet")}
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
