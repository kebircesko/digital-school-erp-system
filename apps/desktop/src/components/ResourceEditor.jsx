import { FormInput } from "./DateInput";
import { t, tm } from "../services/i18n.js";
import { useState } from "react";
import { X } from "lucide-react";
import { api } from "../services/api";
import { moneyInput } from "../services/money.mjs";
import DiscountDuration from "./DiscountDuration";
import Lookup from "./Lookup";
import { useDialog } from "../hooks/useDialog";

export function ResourceEditor({
  config,
  row,
  close,
  saved,
  initialValues = {},
  initialLabels = {},
}) {
  const isNew = row === "new";
  const fields = config.fields.filter((f) => !isNew || !f.editOnly);
  const [form, setForm] = useState(
      Object.fromEntries(
        config.fields.map((f) => [
          f.key,
          row === "new"
            ? (initialValues[f.key] ?? f.default ?? "")
            : (row[f.key] ?? f.default ?? ""),
        ]),
      ),
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useDialog(close, busy);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = {
        ...form,
      };
      for (const f of config.fields) {
        if (f.type === "number") data[f.key] = Number(data[f.key]);
        if (f.type === "discountMonths") {
          if (data[f.key] && Number(data.discount) > 0)
            data[f.key] = Number(data[f.key]);
          else delete data[f.key];
        }
        if (
          f.required !== undefined &&
          data[f.key] === "" &&
          ["password", "date"].includes(f.type ?? "")
        )
          delete data[f.key];
      }
      for (const f of config.fields)
        if (isNew && f.editOnly) delete data[f.key];
      if (row !== "new" && row.version) data.version = row.version;
      await api(config.endpoint + (row === "new" ? "" : "/" + row.id), {
        method: row === "new" ? "POST" : "PATCH",
        body: JSON.stringify(data),
      });
      saved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function render(f) {
    if (f.endpoint)
      return (
        <Lookup
          key={f.key}
          endpoint={f.endpoint}
          label={f.label}
          value={form[f.key]}
          onChange={(id, selected) =>
            setForm({
              ...form,
              ...(isNew && id ? f.onSelect?.(selected) : {}),
              [f.key]: id,
            })
          }
          initialLabel={
            row === "new" ? (initialLabels[f.key] ?? "") : f.initialLabel?.(row)
          }
        />
      );
    if (f.type === "discountMonths")
      return (
        <DiscountDuration
          key={f.key}
          {...form}
          value={form[f.key]}
          onChange={(value) => setForm({ ...form, [f.key]: value })}
        />
      );
    if (f.type === "days")
      return (
        <fieldset key={f.key}>
          <legend>{f.label}</legend>
          <div className="days-options">
            {[
              t("Hën"),
              t("Mar"),
              t("Mër"),
              t("Enj"),
              t("Pre"),
              t("Sht"),
              t("Die"),
            ].map((name, i) => (
              <label key={name}>
                <input
                  type="checkbox"
                  checked={form.days.includes(i + 1)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      days: e.target.checked
                        ? [...form.days, i + 1].sort()
                        : form.days.filter((d) => d !== i + 1),
                    })
                  }
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      );
    if (f.type === "checkbox")
      return (
        <label key={f.key} className="checkbox-label">
          <input
            type="checkbox"
            checked={form[f.key]}
            onChange={(e) =>
              setForm({
                ...form,
                [f.key]: e.target.checked,
              })
            }
          />
          {f.label}
        </label>
      );
    const label = (!isNew && f.editLabel) || f.label;
    return (
      <label key={f.key} className={f.type === "textarea" ? "full" : undefined}>
        {label}
        {f.type === "select" ? (
          <select
            aria-label={f.label}
            value={form[f.key]}
            onChange={(e) =>
              setForm({
                ...form,
                [f.key]: e.target.value,
              })
            }
          >
            {f.options?.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ) : f.type === "textarea" ? (
          <textarea
            aria-label={f.label}
            rows={3}
            value={form[f.key]}
            maxLength={3000}
            onChange={(e) =>
              setForm({
                ...form,
                [f.key]: e.target.value,
              })
            }
          />
        ) : (
          <FormInput
            aria-label={label}
            required={f.required === "new" ? isNew : f.required !== false}
            type={f.type === "money" ? "text" : (f.type ?? "text")}
            inputMode={f.type === "money" ? "decimal" : undefined}
            pattern={f.type === "money" ? "[0-9]+([.][0-9]{1,2})?" : undefined}
            min={f.type === "number" ? (f.min ?? 1) : undefined}
            max={f.type === "number" ? f.max : undefined}
            autoComplete={f.type === "password" ? "new-password" : undefined}
            minLength={f.type === "password" ? 12 : undefined}
            maxLength={f.type === "password" ? 128 : 300}
            value={form[f.key]}
            onChange={(e) =>
              setForm({
                ...form,
                [f.key]:
                  f.type === "money"
                    ? moneyInput(e.target.value)
                    : e.target.value,
              })
            }
          />
        )}
      </label>
    );
  }
  return (
    <div className="modal-backdrop">
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resource-title"
      >
        <div className="modal-heading">
          <h2 id="resource-title">
            {row === "new" ? t("Shto") : t("Ndrysho")} {config.singular}
          </h2>
          <button
            className="icon-button"
            aria-label={t("Mbyll")}
            disabled={busy}
            onClick={close}
          >
            <X size={20} />
          </button>
        </div>
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="form-grid">
            {fields.map(render)}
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
            <button className="primary" disabled={busy}>
              {busy ? t("Duke ruajtur…") : t("Ruaj")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
