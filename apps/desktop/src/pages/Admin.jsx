import { t, tm } from "../services/i18n.js";
import { useState, useEffect } from "react";
import { api, download } from "../services/api";
import { dateTime } from "../services/format";
// Emra të lexueshëm për fushat e detajeve të audit-it.
const detailLabels = {
  get amount() {
    return t("Shuma");
  },
  get method() {
    return t("Metoda");
  },
  get number() {
    return t("Numri");
  },
  get reason() {
    return t("Arsyeja");
  },
  get period() {
    return t("Periudha");
  },
  get day() {
    return t("Dita");
  },
  get revision() {
    return t("Rishikimi");
  },
  get difference() {
    return t("Diferenca");
  },
  get changed() {
    return t("Fushat e ndryshuara");
  },
  get passwordReset() {
    return t("Fjalëkalim i ri");
  },
  get twoFactorReset() {
    return t("2FA u rivendos");
  },
  get title() {
    return t("Titulli");
  },
  get score() {
    return t("Pikët");
  },
  get count() {
    return t("Numri");
  },
  get status() {
    return t("Statusi");
  },
  get recipient() {
    return t("Marrësi");
  },
  get sent() {
    return t("U dërguan");
  },
  get failed() {
    return t("Dështuan");
  },
  get skipped() {
    return t("Të kapërcyer");
  },
  get noEmail() {
    return t("Pa email");
  },
};
function detailValue(value) {
  if (Array.isArray(value)) return value.length ? value.join(", ") : "—";
  if (value === true) return t("Po");
  if (value === false) return t("Jo");
  return (
    {
      CASH: t("Para të gatshme"),
      BANK: t("Bankë"),
      SENT: t("U dërgua"),
      FAILED: t("Dështoi"),
    }[value] ?? value
  );
}
const actions = {
  get TASK_CREATE() {
    return t("Krijim detyre");
  },
  get TASK_UPDATE() {
    return t("Ndryshim detyre");
  },
  get CASH_CLOSE() {
    return t("Mbyllje arke");
  },
  get INVOICE_PRICE_UPDATE() {
    return t("Ndryshim çmimi për muajin");
  },
  get LOGIN() {
    return t("Kyçje");
  },
  get LOGOUT() {
    return t("Çkyçje");
  },
  get STUDENT_CREATE() {
    return t("Regjistrim nxënësi");
  },
  get STUDENT_UPDATE() {
    return t("Ndryshim nxënësi");
  },
  get STUDENT_DELETE() {
    return t("Fshirje nxënësi");
  },
  get COURSE_CREATE() {
    return t("Krijim kursi");
  },
  get COURSE_UPDATE() {
    return t("Ndryshim kursi");
  },
  get COURSE_DELETE() {
    return t("Fshirje kursi");
  },
  get GROUP_CREATE() {
    return t("Krijim grupi");
  },
  get GROUP_UPDATE() {
    return t("Ndryshim grupi");
  },
  get GROUP_DELETE() {
    return t("Fshirje grupi");
  },
  get ENROLLMENT_CREATE() {
    return t("Regjistrim në kurs");
  },
  get ENROLLMENT_END() {
    return t("Përfundim regjistrimi");
  },
  get ENROLLMENT_TRANSFER() {
    return t("Ndërrim grupi");
  },
  get INVOICES_GENERATE() {
    return t("Gjenerim faturash");
  },
  get INVOICE_APPROVE() {
    return t("Aprovim fature");
  },
  get ATTENDANCE_IMPORT() {
    return t("Importim mungesash nga Excel");
  },
  get ADMIN_PASSWORD_RESET_LOCAL() {
    return t("Rivendosje lokale e fjalëkalimit");
  },
  get INVOICE_DEADLINE_UPDATE() {
    return t("Përditësim afati sipas regjistrimit");
  },
  get INVOICE_VOID() {
    return t("Anulim fature");
  },
  get PAYMENT_CREATE() {
    return t("Regjistrim pagese");
  },
  get PAYMENT_REVERSE() {
    return t("Anulim pagese");
  },
  get USER_CREATE() {
    return t("Krijim përdoruesi");
  },
  get USER_UPDATE() {
    return t("Ndryshim përdoruesi");
  },
  get LOGIN_FAILED() {
    return t("Kyçje e dështuar");
  },
  get LOGIN_LOCKED() {
    return t("Llogaria u bllokua");
  },
  get PASSWORD_CHANGE() {
    return t("Ndryshim fjalëkalimi");
  },
  get "2FA_ENABLE"() {
    return t("Aktivizim 2FA");
  },
  get "2FA_DISABLE"() {
    return t("Çaktivizim 2FA");
  },
  get GRADE_CREATE() {
    return t("Regjistrim notash");
  },
  get GRADE_DELETE() {
    return t("Fshirje note");
  },
  get NOTIFY_INVOICES() {
    return t("Email për faturat");
  },
  get NOTIFY_ATTENDANCE() {
    return t("Email për vijueshmërinë");
  },
  get NOTIFY_BATCH() {
    return t("Email-e masive për borxhet");
  },
  get BACKUP_CREATE() {
    return t("Krijim kopjeje rezervë");
  },
};
export default function Admin({ kind }) {
  const [items, setItems] = useState([]),
    [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [search, setSearch] = useState(""),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api(
      kind === "audit"
        ? `/audit?page=${page}&search=${encodeURIComponent(search)}`
        : "/backups",
      {
        signal: controller.signal,
      },
    )
      .then((result) => {
        if (!controller.signal.aborted) {
          setItems(Array.isArray(result) ? result : result.items);
          setPages(Array.isArray(result) ? 1 : result.pages);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [kind, page, search, revision]);
  async function backup() {
    setBusy(true);
    setError("");
    try {
      await api("/backups", {
        method: "POST",
        signal: AbortSignal.timeout(120000),
      });
      setNotice(t("Backup-i i enkriptuar u krijua."));
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function get(name) {
    try {
      await download("/backups/" + name, name);
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t("ADMINISTRIMI")}</span>
          <h1>
            {kind === "audit"
              ? t("Historiku i veprimeve")
              : t("Backup dhe rikthimi")}
          </h1>
          <p>
            {kind === "audit"
              ? t("Veprimet e përdoruesve dhe punët automatike të serverit.")
              : t("Kopje të enkriptuara të databazës së aplikacionit.")}
          </p>
        </div>
        {kind === "backups" && (
          <button className="primary" disabled={busy} onClick={backup}>
            {busy ? t("Duke krijuar…") : t("Krijo backup")}
          </button>
        )}
      </div>
      {error && (
        <div className="error" role="alert">
          {tm(error)}
        </div>
      )}
      {notice && <div className="success">{tm(notice)}</div>}
      <section className="card">
        {kind === "audit" && (
          <div className="table-toolbar">
            <input
              placeholder={t("Kërko veprim…")}
              aria-label={t("Kërko veprim")}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {(kind === "audit"
                  ? [
                      t("Data"),
                      t("Përdoruesi"),
                      t("Veprimi"),
                      t("Regjistrimi"),
                      t("Detajet"),
                    ]
                  : [t("Data"), t("Skedari"), t("Madhësia"), t("Veprimi")]
                ).map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id ?? r.name}>
                  <td className="nowrap">{dateTime(r.createdAt)}</td>
                  {kind === "audit" ? (
                    <>
                      <td>{r.user?.name ?? t("Sistemi automatik")}</td>
                      <td>{actions[r.action] ?? r.action}</td>
                      <td>
                        {r.entityId ? (
                          <code className="entity-id" title={r.entityId}>
                            {r.entityId.length > 20
                              ? r.entityId.slice(0, 8) + "…"
                              : r.entityId}
                          </code>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="audit-details">
                        {r.details
                          ? Object.entries(r.details)
                              .filter(([key]) => !key.endsWith("Id"))
                              .map(
                                ([key, value]) =>
                                  `${detailLabels[key] ?? key}: ${detailValue(value)}`,
                              )
                              .join(" · ")
                          : "—"}
                      </td>
                    </>
                  ) : (
                    <>
                      <td>{r.name}</td>
                      <td>
                        {Math.ceil(r.size / 1024)}
                        {t(" KB")}
                      </td>
                      <td>
                        <button
                          className="text-button"
                          onClick={() => get(r.name)}
                        >
                          {t("Shkarko")}
                        </button>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!items.length && (
          <div className="empty">{t("Nuk ka regjistrime.")}</div>
        )}
        {kind === "audit" && (
          <div className="pagination">
            <span>
              {t("Faqja ")}
              {page}
              {t(" nga ")}
              {pages}
            </span>
            <div>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {t("Para")}
              </button>
              <button
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
              >
                {t("Tjetra")}
              </button>
            </div>
          </div>
        )}
      </section>
      {kind === "backups" && (
        <section className="card backup-notes">
          <h2>{t("Rikthimi i databazës")}</h2>
          <p>
            {t(
              "Rikthimi kryhet nga operatori i serverit në mënyrën e mirëmbajtjes, pasi ndalet API-ja. Komanda krijon një kopje sigurie para rikthimit dhe i revokon sesionet.",
            )}
          </p>
          <code>
            RESTORE_CONFIRM=RESTORE_DIGITAL_SCHOOL npm run backup:restore -w
            @erp/api -- /rruga/backup.erpbackup
          </code>
          <p>
            {t(
              "Ruajeni BACKUP_KEY veçmas; nevojitet për hapjen e backup-it. Backup automatik: çdo ditë në 02:00, Europe/Tirane, kur serveri është aktiv.",
            )}
          </p>
        </section>
      )}
    </>
  );
}
