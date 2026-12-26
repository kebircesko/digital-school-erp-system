import { useState } from "react";
import QRCode from "qrcode";
import { Moon, ShieldCheck, Sun } from "lucide-react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import AutoReminders from "./AutoReminders";
import InvoiceDetails from "./InvoiceDetails";
import LanguageSelector from "./LanguageSelector";
import { useDialog } from "../hooks/useDialog";

// Llogaria ime: ndërrimi i fjalëkalimit dhe verifikimi me dy hapa (TOTP).
export default function AccountSettings({
  user,
  close,
  updated,
  dark,
  setDark,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [passwords, setPasswords] = useState({
      currentPassword: "",
      newPassword: "",
      confirm: "",
    }),
    [setup, setSetup] = useState(null),
    [code, setCode] = useState(""),
    [disablePassword, setDisablePassword] = useState("");
  useDialog(close, busy);

  async function run(action) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const changePassword = (event) => {
    event.preventDefault();
    if (passwords.newPassword !== passwords.confirm)
      return setError(t("Fjalëkalimet e reja nuk përputhen."));
    run(async () => {
      await api("/auth/password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });
      setPasswords({ currentPassword: "", newPassword: "", confirm: "" });
      setNotice(
        t("Fjalëkalimi u ndryshua. Sesionet në pajisje të tjera u mbyllën."),
      );
    });
  };

  const startSetup = () =>
    run(async () => {
      const result = await api("/auth/2fa/setup", { method: "POST" });
      setSetup({ ...result, qr: await QRCode.toDataURL(result.uri) });
      setCode("");
    });

  const enable = (event) => {
    event.preventDefault();
    run(async () => {
      await api("/auth/2fa/enable", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      setSetup(null);
      setCode("");
      updated({ ...user, twoFactorEnabled: true });
      setNotice(t("Verifikimi me dy hapa u aktivizua."));
    });
  };

  const disable = (event) => {
    event.preventDefault();
    run(async () => {
      await api("/auth/2fa/disable", {
        method: "POST",
        body: JSON.stringify({ code, password: disablePassword }),
      });
      setCode("");
      setDisablePassword("");
      updated({ ...user, twoFactorEnabled: false });
      setNotice(t("Verifikimi me dy hapa u çaktivizua."));
    });
  };

  const codeInput = (
    <label>
      {t("Kodi 6-shifror")}
      <input
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        required
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
      />
    </label>
  );

  return (
    <div className="modal-backdrop">
      <section
        className="modal account-settings"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
      >
        <h2 id="account-title">{t("Llogaria ime")}</h2>
        <p>
          {user.name} · {user.email}
        </p>
        <div className="button-row account-preferences">
          <LanguageSelector />
          <button
            type="button"
            className="secondary"
            onClick={() => setDark(!dark)}
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
            {t("Ndrysho temën")}
          </button>
        </div>
        {user.role === "ADMIN" && <AutoReminders />}
        {user.role === "ADMIN" && <InvoiceDetails />}

        <form onSubmit={changePassword}>
          <h3>{t("Ndrysho fjalëkalimin")}</h3>
          <label>
            {t("Fjalëkalimi aktual")}
            <input
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
              value={passwords.currentPassword}
              onChange={(e) =>
                setPasswords({ ...passwords, currentPassword: e.target.value })
              }
            />
          </label>
          <label>
            {t("Fjalëkalimi i ri (minimum 12 karaktere)")}
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={passwords.newPassword}
              onChange={(e) =>
                setPasswords({ ...passwords, newPassword: e.target.value })
              }
            />
          </label>
          <label>
            {t("Përsërit fjalëkalimin e ri")}
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={passwords.confirm}
              onChange={(e) =>
                setPasswords({ ...passwords, confirm: e.target.value })
              }
            />
          </label>
          <button type="submit" className="secondary" disabled={busy}>
            {t("Ruaj fjalëkalimin")}
          </button>
        </form>

        <div className="account-2fa">
          <h3>
            <ShieldCheck size={18} /> {t("Verifikimi me dy hapa (2FA)")}
          </h3>
          {user.twoFactorEnabled ? (
            <form onSubmit={disable}>
              <p className="success">{t("Aktiv")}</p>
              <label>
                {t("Fjalëkalimi")}
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                />
              </label>
              {codeInput}
              <button type="submit" className="danger" disabled={busy}>
                {t("Çaktivizo 2FA")}
              </button>
            </form>
          ) : setup ? (
            <form onSubmit={enable}>
              <p>
                {t(
                  "Skanoni kodin QR me Google Authenticator, Microsoft Authenticator ose aplikacion të ngjashëm, pastaj shkruani kodin që shfaqet.",
                )}
              </p>
              <img
                className="account-qr"
                src={setup.qr}
                alt={t("Kodi QR për aplikacionin autentifikues")}
                width={180}
                height={180}
              />
              <p>
                {t("Ose shkruajeni manualisht:")} <code>{setup.secret}</code>
              </p>
              {codeInput}
              <button type="submit" className="primary" disabled={busy}>
                {t("Aktivizo 2FA")}
              </button>
            </form>
          ) : (
            <>
              <p>
                {t(
                  "Shton një kod nga telefoni në çdo kyçje. Rekomandohet për administratorët.",
                )}
              </p>
              <button
                type="button"
                className="secondary"
                onClick={startSetup}
                disabled={busy}
              >
                {t("Konfiguro 2FA")}
              </button>
            </>
          )}
        </div>

        {error && (
          <div className="error" role="alert">
            {tm(error)}
          </div>
        )}
        {notice && (
          <div className="success" role="status">
            {notice}
          </div>
        )}
        <div className="modal-actions">
          <button className="secondary" onClick={close} disabled={busy}>
            {t("Mbyll")}
          </button>
        </div>
      </section>
    </div>
  );
}
