import { useEffect, useState } from "react";
import { BellRing, Send, Settings2 } from "lucide-react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import { dateTime } from "../services/format";
import ConfirmDialog from "./ConfirmDialog";
import { pill } from "./Pill";

// Një rresht te Përmbledhja; cilësimet janë te dritarja e llogarisë.
export function AutoReminderStatus({ openSettings }) {
  const [state, setState] = useState(null);
  useEffect(() => {
    let active = true;
    const load = () =>
      api("/notifications/reminders")
        .then((result) => active && setState(result))
        .catch(() => {});
    load();
    window.addEventListener("reminders-updated", load);
    return () => {
      active = false;
      window.removeEventListener("reminders-updated", load);
    };
  }, []);
  if (!state?.settings) return null;
  const { settings, emailConfigured } = state;
  return (
    <p className="auto-reminders-line">
      {t("Kujtesat automatike:")}{" "}
      {!settings.enabled
        ? pill(t("Joaktive"), "neutral")
        : emailConfigured
          ? pill(t("Aktive"), "success")
          : pill(t("Email-i nuk është konfiguruar"), "warning")}
      {openSettings && (
        <button type="button" className="text-button" onClick={openSettings}>
          {t("Cilësimet")}
        </button>
      )}
    </p>
  );
}
// Cilësimet e kujtesave automatike me email, vetëm për adminin.
export default function AutoReminders() {
  const [state, setState] = useState(null);
  const [form, setForm] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  function load(signal) {
    return api("/notifications/reminders", { signal })
      .then((result) => {
        if (!signal?.aborted) setState(result);
      })
      .catch((e) => {
        if (!signal?.aborted) setError(e.message);
      });
  }
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, []);
  if (!state?.settings) return null;
  const { settings, lastRun, emailConfigured } = state;
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const saved = await api("/notifications/reminders", {
        method: "PATCH",
        body: JSON.stringify({
          enabled: form.enabled,
          daysBefore: Number(form.daysBefore),
          repeatDays: Number(form.repeatDays),
          maxOverdue: Number(form.maxOverdue),
        }),
      });
      setState({ ...state, settings: saved });
      setForm(null);
      window.dispatchEvent(new Event("reminders-updated"));
      setNotice(t("Cilësimet e kujtesave u ruajtën."));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function runNow() {
    setError("");
    setNotice("");
    const result = await api("/notifications/reminders/run", {
      method: "POST",
      body: "{}",
    });
    await load();
    setNotice(
      t("U dërguan: {0} · Dështuan: {1} · Pa email: {2}", [
        result.sent,
        result.failed,
        result.noEmail,
      ]),
    );
    window.dispatchEvent(new Event("billing-updated"));
  }
  const number = (key, label, min, max, hint) => (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        required
        value={form[key]}
        onChange={(event) => setForm({ ...form, [key]: event.target.value })}
      />
      <small>{hint}</small>
    </label>
  );
  return (
    <div className="auto-reminders" aria-label={t("Kujtesat automatike")}>
      <div className="auto-reminders-summary">
        <BellRing size={18} aria-hidden="true" />
        <div>
          <strong>
            {t("Kujtesat automatike")}{" "}
            {settings.enabled
              ? pill(t("Aktive"), "success")
              : pill(t("Joaktive"), "neutral")}
          </strong>
          <p>
            {settings.enabled
              ? t(
                  "Çdo ditë në 09:00: email {0} ditë para afatit dhe çdo {1} ditë pas afatit (deri në {2} herë).",
                  [
                    settings.daysBefore,
                    settings.repeatDays,
                    settings.maxOverdue,
                  ],
                )
              : t(
                  "Prindërit nuk marrin kujtesa automatike. Aktivizojini që të mos i dërgoni me dorë.",
                )}
          </p>
          {lastRun && (
            <small>
              {t(
                "Ekzekutimi i fundit: {0} · {1} dërguar · {2} dështuan · {3} pa email",
                [
                  dateTime(lastRun.at),
                  lastRun.sent,
                  lastRun.failed,
                  lastRun.noEmail,
                ],
              )}
            </small>
          )}
          {!emailConfigured && (
            <small className="auto-reminders-warning">
              {t(
                "Email-i nuk është konfiguruar në server (SMTP). Kujtesat nuk mund të dërgohen.",
              )}
            </small>
          )}
        </div>
        {!form && (
          <div className="auto-reminders-actions">
            <button
              className="secondary"
              onClick={() => setForm({ ...settings })}
            >
              <Settings2 size={16} aria-hidden="true" />
              {t("Cilësimet")}
            </button>
            <button
              className="secondary"
              disabled={busy || !emailConfigured}
              onClick={() => setConfirming(true)}
            >
              <Send size={16} aria-hidden="true" />
              {t("Dërgo tani")}
            </button>
          </div>
        )}
      </div>
      {form && (
        <form className="auto-reminders-form" onSubmit={save}>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(event) =>
                setForm({ ...form, enabled: event.target.checked })
              }
            />
            {t("Dërgo kujtesa automatikisht çdo ditë në 09:00")}
          </label>
          <div className="auto-reminders-fields">
            {number(
              "daysBefore",
              t("Ditë para afatit"),
              0,
              14,
              t("0 = pa kujtesë para afatit"),
            )}
            {number(
              "repeatDays",
              t("Përsërit pas afatit çdo (ditë)"),
              1,
              30,
              t("p.sh. 7 = një herë në javë"),
            )}
            {number(
              "maxOverdue",
              t("Sa herë pas afatit"),
              0,
              10,
              t("0 = pa kujtesë pas afatit"),
            )}
          </div>
          <div className="auto-reminders-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => setForm(null)}
            >
              {t("Anulo")}
            </button>
            <button className="primary" disabled={busy}>
              {t("Ruaj")}
            </button>
          </div>
        </form>
      )}
      {confirming && (
        <ConfirmDialog
          title={t("Dërgo kujtesat")}
          label={t("Dërgo tani")}
          run={runNow}
          close={() => setConfirming(false)}
        >
          <p>
            {t(
              "Dërgo tani kujtesat që u takojnë sot? Faturat që janë kujtuar më parë nuk dërgohen sërish.",
            )}
          </p>
        </ConfirmDialog>
      )}
      {notice && (
        <p className="success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {tm(error)}
        </p>
      )}
    </div>
  );
}
