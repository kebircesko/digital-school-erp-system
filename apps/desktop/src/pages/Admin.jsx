import { t } from "../services/i18n.js";
import { useState, useEffect } from "react";
import { api, download } from "../services/api";
import { dateTime } from "../services/format";
import { Messages, Pager } from "../components/ListParts";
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
  get enabled() {
    return t("Aktive");
  },
  get daysBefore() {
    return t("Ditë para afatit");
  },
  get repeatDays() {
    return t("Përsërit pas afatit çdo (ditë)");
  },
  get maxOverdue() {
    return t("Sa herë pas afatit");
  },
  get previousDiscount() {
    return t("Zbritja e mëparshme");
  },
  get discount() {
    return t("Zbritja");
  },
  get discountUntil() {
    return t("Zbritja vlen deri");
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
const changedFields = () => ({
  name: t("Emri"),
  email: t("Emaili"),
  role: t("Roli"),
  active: t("Llogari aktive"),
});
function detailValue(value) {
  if (Array.isArray(value))
    return value.length
      ? value.map((key) => changedFields()[key] ?? key).join(", ")
      : "—";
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
  get ENROLLMENT_DISCOUNT() {
    return t("Ndryshim zbritjeje");
  },
  get ENROLLMENT_TRANSFER() {
    return t("Ndërrim niveli");
  },
  get INVOICE_DETAILS_UPDATE() {
    return t("Ndryshim i të dhënave në faturë");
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
  get REMINDER_SETTINGS() {
    return t("Cilësime të kujtesave");
  },
  get REMINDERS_RUN() {
    return t("Kujtesa automatike të pagesave");
  },
  get TERM_PRICE_CORRECT() {
    return t("Korrigjim i çmimit sipas periudhës");
  },
  get TERM_SCHEDULE_CORRECT() {
    return t("Korrigjim i datave të periudhës");
  },
  get TERM_D_MERGE_A() {
    return t("Bashkim i periudhave");
  },
  get TERM_D_ARCHIVE() {
    return t("Arkivim i periudhës");
  },
  get DEMO_DATA_CREATE() {
    return t("Krijim i të dhënave provuese");
  },
  get BACKUP_CREATE() {
    return t("Krijim kopjeje rezervë");
  },
};
const plain = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
// Serveri ruan kode; kërkimi bëhet me emrat që shihen në ekran.
function auditQuery(page, search) {
  const text = plain(search.trim());
  const matches = text
    ? Object.keys(actions).filter((key) => plain(actions[key]).includes(text))
    : [];
  return new URLSearchParams({
    page: String(page),
    ...(text ? { search: search.trim() } : {}),
    ...(matches.length ? { actions: matches.join(",") } : {}),
  });
}
const fileSize = (bytes) =>
  bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.ceil(bytes / 1024)} KB`;
export default function Admin({ kind }) {
  const [items, setItems] = useState(null),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [pages, setPages] = useState(1),
    [search, setSearch] = useState(""),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        api(
          kind === "audit" ? `/audit?${auditQuery(page, search)}` : "/backups",
          { signal: controller.signal },
        )
          .then((result) => {
            if (controller.signal.aborted) return;
            setError("");
            setItems(Array.isArray(result) ? result : result.items);
            setPages(Array.isArray(result) ? 1 : result.pages);
            setTotal(Array.isArray(result) ? result.length : result.total);
          })
          .catch((e) => {
            if (!controller.signal.aborted) setError(e.message);
          }),
      search ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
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
      <Messages
        error={error}
        notice={notice}
        clearError={() => setError("")}
        clearNotice={() => setNotice("")}
      />
      <section className="card">
        {kind === "audit" && (
          <div className="table-toolbar">
            <input
              placeholder={t("Kërko veprimin ose përdoruesin…")}
              aria-label={t("Kërko veprim")}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
        <div className="table-scroll stacked-table">
          <table>
            <thead>
              <tr>
                {(kind === "audit"
                  ? [
                      t("Data"),
                      t("Përdoruesi"),
                      t("Veprimi"),
                      t("Për kë / çka"),
                      t("Detajet"),
                    ]
                  : [t("Data"), t("Skedari"), t("Madhësia"), t("Veprimi")]
                ).map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items?.map((r) => (
                <tr key={r.id ?? r.name}>
                  <td className="nowrap" data-label={t("Data")}>
                    {dateTime(r.createdAt)}
                  </td>
                  {kind === "audit" ? (
                    <>
                      <td data-label={t("Përdoruesi")}>
                        {r.user?.name ?? t("Sistemi automatik")}
                      </td>
                      <td data-label={t("Veprimi")}>
                        {actions[r.action] ?? r.action}
                      </td>
                      <td data-label={t("Për kë / çka")}>
                        {r.subject ??
                          // ID-të që s'kanë më emër (p.sh. të fshirat) nuk i thonë gjë askujt.
                          (/^[0-9a-f-]{36}$/i.test(r.entityId ?? "")
                            ? "—"
                            : (r.entityId ?? "—"))}
                      </td>
                      <td className="audit-details" data-label={t("Detajet")}>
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
                      <td data-label={t("Skedari")}>{r.name}</td>
                      <td data-label={t("Madhësia")}>{fileSize(r.size)}</td>
                      <td>
                        <button
                          className="secondary"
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
        {!items && !error && (
          <p className="empty" role="status">
            {t("Duke ngarkuar…")}
          </p>
        )}
        {items && !items.length && (
          <div className="empty">
            {kind === "audit"
              ? t("Nuk ka regjistrime për këto filtra.")
              : t("Ende nuk ka backup. Krijojeni të parin.")}
          </div>
        )}
        <Pager data={{ total, pages }} page={page} setPage={setPage} />
      </section>
      {kind === "backups" && (
        <details className="card backup-notes">
          <summary>{t("Si rikthehet databaza (për teknikun)")}</summary>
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
        </details>
      )}
    </>
  );
}
