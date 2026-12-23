import { FormInput } from "./DateInput";
import { t, tm } from "../services/i18n.js";
import { useState, useEffect } from "react";
import Lookup from "./Lookup";
import { calendarDay, date, euro, monthLabel } from "../services/format";
import { moneyInput } from "../services/money.mjs";
import { X } from "lucide-react";
import { api } from "../services/api";
import { useDialog } from "../hooks/useDialog";
import DiscountDuration, { discountEnd } from "./DiscountDuration";
import { InvoiceDialog } from "./InvoiceDialog";
const empty = {
  firstName: "",
  lastName: "",
  birthDate: "",
  parentName: "",
  parentPhone: "",
  parentEmail: "",
  address: "",
  notes: "",
  status: "ACTIVE",
};
const DRAFT_KEY = "student-draft";
function readDraft() {
  try {
    const value = JSON.parse(localStorage.getItem(DRAFT_KEY));
    return value && typeof value === "object" ? { ...empty, ...value } : null;
  } catch {
    return null;
  }
}
export default function StudentModal({
  student,
  close,
  saved,
  readOnly,
  user,
}) {
  const [step, setStep] = useState("details");
  const [withGroup, setWithGroup] = useState(student === "new");
  const [matches, setMatches] = useState([]);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  const [registration, setRegistration] = useState(null);
  const [enrollment, setEnrollment] = useState({
    groupId: "",
    groupName: "",
    startDate: calendarDay(),
    endDate: "",
    monthlyPrice: "0.00",
    discount: "0.00",
    discountMonths: "",
    offer: "",
    issueInvoice: false,
  });
  const [draft] = useState(() => (student === "new" ? readDraft() : null));
  const [form, setForm] = useState(
      student === "new"
        ? (draft ?? empty)
        : {
            firstName: student.firstName,
            lastName: student.lastName,
            birthDate: student.birthDate.slice(0, 10),
            parentName: student.parentName,
            parentPhone: student.parentPhone,
            parentEmail: student.parentEmail ?? "",
            address: student.address ?? "",
            notes: student.notes ?? "",
            status: student.status,
          },
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    setMatches([]);
    setAllowDuplicate(false);
  }, [form.firstName, form.lastName, form.birthDate]);
  // Paralajmëron gjatë shkrimit, para se të plotësohet forma.
  useEffect(() => {
    const firstName = form.firstName.trim(),
      lastName = form.lastName.trim();
    if (student !== "new" || firstName.length < 2 || lastName.length < 2)
      return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api(
        `/admin-tools/duplicates?${new URLSearchParams({ firstName, lastName, related: "true", requestId, ...(form.birthDate ? { birthDate: form.birthDate } : {}) })}`,
        { signal: controller.signal },
      )
        .then((rows) => {
          if (!controller.signal.aborted) setMatches(rows);
        })
        .catch(() => {});
    }, 500);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [form.firstName, form.lastName, form.birthDate, student, requestId]);
  const strong = matches.filter((row) => row.match !== "surname");
  const relatives = matches.filter((row) => row.match === "surname");
  useDialog(close, busy, !registration);
  useEffect(() => {
    if (student !== "new") return;
    const timer = setTimeout(() => {
      const filled = Object.entries(form).some(
        ([key, value]) => value && value !== empty[key],
      );
      if (filled) localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
      else localStorage.removeItem(DRAFT_KEY);
    }, 400);
    return () => clearTimeout(timer);
  }, [form, student]);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const duplicateRows = await api(
        `/admin-tools/duplicates?${new URLSearchParams({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), birthDate: form.birthDate, ...(student === "new" && withGroup ? { requestId } : {}), ...(student === "new" ? {} : { excludeId: student.id }) })}`,
      );
      if (duplicateRows.length) setMatches(duplicateRows);
      if (duplicateRows.length && !allowDuplicate) return;
      if (student === "new" && withGroup && step !== "review") {
        if (
          step === "group" &&
          Number(enrollment.discount) > Number(enrollment.monthlyPrice)
        )
          throw new Error(t("Zbritja nuk mund ta tejkalojë çmimin."));
        setStep(step === "details" ? "group" : "review");
        return;
      }
      const onboard = student === "new" && withGroup;
      const { groupName, discountMonths, ...enrollmentData } = enrollment;
      const result = await api(
        onboard
          ? "/admin-tools/onboard"
          : student === "new"
            ? "/students"
            : `/students/${student.id}`,
        {
          method: student === "new" ? "POST" : "PATCH",
          body: JSON.stringify({
            ...form,
            allowDuplicate,
            ...(onboard
              ? {
                  status: "ACTIVE",
                  ...enrollmentData,
                  requestId,
                  ...(discountMonths && Number(enrollment.discount) > 0
                    ? { discountMonths: Number(discountMonths) }
                    : {}),
                  ...(enrollmentData.endDate ? {} : { endDate: undefined }),
                }
              : {}),
            ...(student === "new"
              ? {}
              : {
                  version: student.version,
                }),
          }),
        },
      );
      if (student === "new") localStorage.removeItem(DRAFT_KEY);
      window.dispatchEvent(new Event("student-updated"));
      if (onboard) window.dispatchEvent(new Event("billing-updated"));
      if (onboard && result.invoice) setRegistration(result);
      else saved(onboard ? result.student : result);
    } catch (e) {
      if (e.details?.duplicates) {
        setMatches(e.details.duplicates);
        setAllowDuplicate(false);
      }
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function field(key, label, type = "text", required = true, maxLength = 160) {
    return (
      <label>
        {label}
        <FormInput
          autoFocus={key === "firstName"}
          disabled={readOnly || busy}
          type={type}
          required={required}
          maxLength={maxLength}
          value={form[key] ?? ""}
          max={type === "date" ? calendarDay() : undefined}
          onChange={(e) =>
            setForm({
              ...form,
              [key]: e.target.value,
            })
          }
        />
      </label>
    );
  }
  if (registration)
    return (
      <InvoiceDialog
        id={registration.invoice.id}
        user={user}
        pay
        close={() => saved(registration.student)}
      />
    );
  return (
    <div className="modal-backdrop">
      <section
        className="modal student-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-title"
      >
        <div className="modal-heading">
          <div>
            <span className="eyebrow">{t("TË DHËNAT E NXËNËSIT")}</span>
            <h2 id="student-title">
              {student === "new"
                ? t("Regjistro nxënës")
                : readOnly
                  ? t("Profili i nxënësit")
                  : t("Ndrysho nxënësin")}
            </h2>
          </div>
          <button
            className="icon-button"
            disabled={busy}
            aria-label={t("Mbyll formularin")}
            onClick={close}
          >
            <X size={21} />
          </button>
        </div>
        <form onSubmit={submit}>
          <div className="student-form-body">
            {draft && step === "details" && (
              <p className="draft-note" role="status">
                {t("U rikthye drafti i paruajtur.")}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    localStorage.removeItem(DRAFT_KEY);
                    setForm(empty);
                  }}
                >
                  {t("Fillo nga e para")}
                </button>
              </p>
            )}
            {student === "new" && withGroup && (
              <ol className="stepper" aria-label={t("Hapat e regjistrimit")}>
                {[
                  ["details", t("Nxënësi")],
                  ["group", t("Grupi dhe çmimi")],
                  ["review", t("Konfirmimi")],
                ].map(([id, label], index, all) => {
                  const current = all.findIndex(([key]) => key === step);
                  return (
                    <li
                      key={id}
                      className={
                        index < current
                          ? "done"
                          : index === current
                            ? "current"
                            : ""
                      }
                      aria-current={index === current ? "step" : undefined}
                    >
                      <span>{index + 1}</span>
                      {label}
                    </li>
                  );
                })}
              </ol>
            )}
            {step === "details" && (
              <div className="form-grid">
                {field("firstName", t("Emri"), "text", true, 80)}
                {field("lastName", t("Mbiemri"), "text", true, 80)}
                {field("birthDate", t("Data e lindjes"), "date")}
                {/* Nxënësi i ri që futet në grup duhet të jetë aktiv. */}
                {!(student === "new" && withGroup) && (
                  <label>
                    {t("Statusi")}
                    <select
                      disabled={readOnly || busy}
                      value={form.status}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          status: e.target.value,
                        })
                      }
                    >
                      <option value="ACTIVE">{t("Aktiv")}</option>
                      <option value="INACTIVE">{t("Joaktiv")}</option>
                    </select>
                  </label>
                )}
                {field("parentName", t("Emri i prindit / kujdestarit"))}
                {field("parentPhone", t("Telefoni i prindit"), "tel", true, 30)}
                {field(
                  "parentEmail",
                  t("Email-i i prindit (për njoftime)"),
                  "email",
                  false,
                  254,
                )}
                <div className="full">
                  {field("address", t("Adresa"), "text", false, 300)}
                </div>
                <label className="full">
                  {t("Shënime shtesë")}
                  <textarea
                    disabled={readOnly || busy}
                    maxLength={2000}
                    rows={3}
                    value={form.notes}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        notes: e.target.value,
                      })
                    }
                  />
                </label>
              </div>
            )}
            {student === "new" && step === "details" && (
              <label className="workflow-check">
                <input
                  type="checkbox"
                  checked={withGroup}
                  disabled={busy}
                  onChange={(e) => setWithGroup(e.target.checked)}
                />
                {t("Vazhdo me grupin dhe faturën e parë")}
              </label>
            )}
            {step === "group" && (
              <fieldset disabled={busy} className="workflow-fields">
                <Lookup
                  endpoint="/groups?status=ACTIVE"
                  label={t("Grupi")}
                  value={enrollment.groupId}
                  initialLabel={enrollment.groupName}
                  onChange={(id, row) =>
                    setEnrollment({
                      ...enrollment,
                      groupId: id,
                      groupName: row?.name ?? "",
                      monthlyPrice:
                        row?.course?.monthlyPrice ?? enrollment.monthlyPrice,
                    })
                  }
                />
                <div className="form-grid">
                  {[
                    ["startDate", "Data e fillimit", "date"],
                    ["endDate", "Data e përfundimit", "date"],
                    ["monthlyPrice", "Çmimi individual mujor EUR", "text"],
                    ["discount", "Zbritja mujore EUR", "text"],
                  ].map(([key, label, type]) => (
                    <label key={key}>
                      {t(label)}
                      <FormInput
                        type={type}
                        required={key !== "endDate"}
                        value={enrollment[key]}
                        min={
                          key === "endDate" ? enrollment.startDate : undefined
                        }
                        inputMode={type === "text" ? "decimal" : undefined}
                        pattern={
                          type === "text" ? "[0-9]+([.][0-9]{1,2})?" : undefined
                        }
                        onChange={(e) =>
                          setEnrollment({
                            ...enrollment,
                            [key]:
                              type === "text"
                                ? moneyInput(e.target.value)
                                : e.target.value,
                          })
                        }
                      />
                    </label>
                  ))}
                  <DiscountDuration
                    {...enrollment}
                    value={enrollment.discountMonths}
                    onChange={(discountMonths) =>
                      setEnrollment({ ...enrollment, discountMonths })
                    }
                  />
                </div>
                <label>
                  {t("Oferta / Shënime")}
                  <textarea
                    maxLength={300}
                    value={enrollment.offer}
                    onChange={(e) =>
                      setEnrollment({ ...enrollment, offer: e.target.value })
                    }
                  />
                </label>
                {user?.role === "ADMIN" && (
                  <label className="workflow-check">
                    <input
                      type="checkbox"
                      checked={enrollment.issueInvoice}
                      onChange={(e) =>
                        setEnrollment({
                          ...enrollment,
                          issueInvoice: e.target.checked,
                        })
                      }
                    />
                    {t("Lësho faturën e parë pas konfirmimit")}
                  </label>
                )}
              </fieldset>
            )}
            {step === "review" && (
              <div className="workflow-review">
                <h3>
                  {form.firstName} {form.lastName}
                </h3>
                <dl>
                  {[
                    [t("Grupi"), enrollment.groupName],
                    [
                      t("Periudha"),
                      `${date(enrollment.startDate)} – ${enrollment.endDate ? date(enrollment.endDate) : t("Pa afat")}`,
                    ],
                    [
                      t("Çmimi në muaj"),
                      euro(
                        Number(enrollment.monthlyPrice) -
                          Number(enrollment.discount),
                      ),
                    ],
                    ...(Number(enrollment.discount) > 0
                      ? [
                          [
                            t("Zbritja"),
                            enrollment.discountMonths
                              ? t(
                                  "{0} deri në fund të {1}, pastaj {2} në muaj.",
                                  [
                                    euro(enrollment.discount),
                                    monthLabel(
                                      discountEnd(
                                        enrollment.startDate,
                                        enrollment.discountMonths,
                                      ),
                                    ),
                                    euro(enrollment.monthlyPrice),
                                  ],
                                )
                              : t("{0} çdo muaj, pa afat.", [
                                  euro(enrollment.discount),
                                ]),
                          ],
                        ]
                      : []),
                    [
                      t("Fatura e parë"),
                      monthLabel(enrollment.startDate.slice(0, 7)),
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                {Number(enrollment.monthlyPrice) ===
                  Number(enrollment.discount) && (
                  <p className="duplicate-warning" role="alert">
                    {t(
                      "Çmimi është 0.00 €: ky nxënës nuk do të ketë çka të paguajë. Kthehuni nëse është gabim.",
                    )}
                  </p>
                )}
                <p>
                  {enrollment.issueInvoice
                    ? t("Fatura do të lëshohet dhe do të hapet pagesa.")
                    : t("Fatura e parë do të jetë për aprovim.")}
                </p>
              </div>
            )}
            {error && (
              <div className="error" role="alert">
                {tm(error)}
              </div>
            )}
          </div>
          <div className="duplicate-panel">
            {relatives.length > 0 && step === "details" && (
              <p className="muted" role="status">
                {t("Nxënës të tjerë me mbiemrin {0}: {1}", [
                  form.lastName.trim(),
                  relatives
                    .map((row) => `${row.firstName} (${date(row.birthDate)})`)
                    .join(", "),
                ])}
              </p>
            )}
            {strong.length > 0 && (
              <div className="duplicate-warning" role="alert">
                <strong>
                  {strong[0].match === "similar"
                    ? t(
                        "Ekziston nxënës me emër të ngjashëm. Kontrolloni para se ta ruani.",
                      )
                    : t("Ekziston nxënës me të njëjtin emër dhe datëlindje.")}
                </strong>
                {strong.map((row) => (
                  <p key={row.id}>
                    {row.firstName} {row.lastName} · {date(row.birthDate)} ·{" "}
                    {row.parentName} · {row.parentPhone}
                    {row.status === "INACTIVE" && ` · ${t("Joaktiv")}`}
                  </p>
                ))}
                <label className="workflow-check">
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={allowDuplicate}
                    onChange={(e) => setAllowDuplicate(e.target.checked)}
                  />
                  {t("E kontrollova; ky është nxënës tjetër.")}
                </label>
              </div>
            )}
          </div>
          <div className="modal-actions">
            {step !== "details" && (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => setStep(step === "review" ? "group" : "details")}
              >
                {t("Kthehu")}
              </button>
            )}
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={close}
            >
              {readOnly ? t("Mbyll") : t("Anulo")}
            </button>
            {!readOnly && (
              <button className="primary" disabled={busy}>
                {busy
                  ? t("Duke ruajtur…")
                  : student === "new" && withGroup
                    ? step === "review"
                      ? enrollment.issueInvoice
                        ? t("Regjistro dhe lësho faturën")
                        : t("Konfirmo regjistrimin")
                      : t("Vazhdo")
                    : t("Ruaj nxënësin")}
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
