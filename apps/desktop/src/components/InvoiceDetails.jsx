import { useEffect, useState } from "react";
import { FileText, Settings2, Upload } from "lucide-react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";

const FIELDS = [
  ["fiscalNumber", "Nr. Fiskal"],
  ["businessNumber", "Nr. i Biznesit"],
  ["vatNumber", "Nr. i TVSH-së"],
  ["phone", "Telefoni"],
  ["email", "Emaili"],
  ["address", "Adresa"],
  ["bankAccount", "Llogaria bankare"],
  ["issuer", "Faturoi (emri dhe mbiemri)"],
];
const MAX_SIDE = 700;

// Vula bëhet PNG e vogël; sfondi i bardhë hiqet, që teksti poshtë të lexohet.
async function readStamp(file) {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Vula duhet të jetë foto PNG ose JPG.");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < image.data.length; i += 4)
    if (Math.min(image.data[i], image.data[i + 1], image.data[i + 2]) > 225)
      image.data[i + 3] = 0;
  context.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png").split(",")[1];
}

// Të dhënat e shkollës dhe vula në faturë, vetëm për adminin.
export default function InvoiceDetails() {
  const [details, setDetails] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api("/invoice-details", { signal: controller.signal })
      .then((result) => !controller.signal.aborted && setDetails(result))
      .catch((e) => !controller.signal.aborted && setError(e.message));
    return () => controller.abort();
  }, []);
  async function choose(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    try {
      const stamp = await readStamp(file);
      setForm((previous) => ({ ...previous, stamp }));
    } catch (e) {
      setError(e.message);
    }
  }
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      setDetails(
        await api("/invoice-details", {
          method: "PUT",
          body: JSON.stringify(form),
        }),
      );
      setForm(null);
      setNotice(t("Të dhënat e faturës u ruajtën."));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auto-reminders" aria-label={t("Të dhënat në faturë")}>
      <div className="auto-reminders-summary">
        <FileText size={18} aria-hidden="true" />
        <div>
          <strong>{t("Të dhënat në faturë")}</strong>
          <p>{t("Numrat e shkollës, kontakti, llogaria bankare dhe vula.")}</p>
        </div>
        {details && !form && (
          <div className="auto-reminders-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setNotice("");
                setForm({ ...details });
              }}
            >
              <Settings2 size={16} aria-hidden="true" />
              {t("Ndrysho")}
            </button>
          </div>
        )}
      </div>
      {form && (
        <form className="auto-reminders-form" onSubmit={save}>
          <div className="invoice-details-fields">
            {FIELDS.map(([key, label]) => (
              <label key={key}>
                {t(label)}
                <input
                  maxLength={200}
                  value={form[key]}
                  disabled={busy}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <div className="invoice-stamp">
            {form.stamp ? (
              <img
                src={`data:image/png;base64,${form.stamp}`}
                alt={t("Vula")}
              />
            ) : (
              <span className="muted">{t("Pa vulë")}</span>
            )}
            <label className="secondary invoice-stamp-upload">
              <Upload size={16} aria-hidden="true" />
              {form.stamp ? t("Ndrysho vulën") : t("Ngarko vulën")}
              <input
                type="file"
                accept="image/png,image/jpeg"
                disabled={busy}
                onChange={choose}
              />
            </label>
            {form.stamp && (
              <button
                type="button"
                className="text-button"
                disabled={busy}
                onClick={() => setForm({ ...form, stamp: "" })}
              >
                {t("Hiqe vulën")}
              </button>
            )}
          </div>
          <div className="button-row">
            <button className="primary" disabled={busy}>
              {busy ? t("Duke ruajtur…") : t("Ruaj")}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setForm(null);
                setError("");
              }}
            >
              {t("Anulo")}
            </button>
          </div>
        </form>
      )}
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
    </div>
  );
}
