import StudentExtras from "./StudentExtras";
import Badge from "./Badge";
import { t, tm } from "../services/i18n.js";
import { useEffect, useState } from "react";
import { useDialog } from "../hooks/useDialog";
import { api, download } from "../services/api";
import { InvoiceDialog, invoiceStatuses } from "./InvoiceDialog";
import { PaymentEditor } from "./PaymentEditor";
import OutstandingMonths from "./OutstandingMonths";
import AdminTasks from "./AdminTasks";
import {
  calendarDay,
  date,
  dateTime,
  euro,
  monthLabel,
} from "../services/format";
import { discountText } from "./Pill";
import RegisteredDate from "./RegisteredDate";
import DiscountDialog from "./DiscountDialog";
import EndEnrollmentDialog from "./EndEnrollmentDialog";
import MissingInvoiceMonths from "./MissingInvoiceMonths";
const LIMIT = 6;
function ShowAll({ rows, all, show }) {
  if (all || rows.length <= LIMIT) return null;
  return (
    <button className="text-button profile-more" onClick={show}>
      {t("Shfaq të gjitha ({0})", [rows.length])}
    </button>
  );
}
export default function StudentHistory({
  id,
  name,
  close,
  student,
  edit,
  enroll,
  createInvoice,
  canManageTasks = false,
  canManageEnrollments = false,
  role,
}) {
  const [invoice, setInvoice] = useState(null);
  const [revision, setRevision] = useState(0);
  const [ending, setEnding] = useState(null);
  const [discounting, setDiscounting] = useState(null);
  const [paying, setPaying] = useState(false);
  const [notice, setNotice] = useState("");
  const [allInvoices, setAllInvoices] = useState(false);
  const [allPayments, setAllPayments] = useState(false);
  useDialog(close, false, !invoice && !ending && !paying && !discounting);
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api("/students/" + id + "/history", {
      signal: controller.signal,
    })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [id, revision]);
  async function document(kind, row) {
    try {
      await download(`/${kind}/${row.id}/pdf`, row.number + ".pdf", true);
    } catch (e) {
      setError(e.message);
    }
  }
  if (ending)
    return (
      <EndEnrollmentDialog
        enrollment={ending}
        name={name}
        close={() => setEnding(null)}
        saved={() => {
          setEnding(null);
          setRevision((v) => v + 1);
        }}
      />
    );
  if (discounting)
    return (
      <DiscountDialog
        row={discounting}
        name={name}
        close={() => setDiscounting(null)}
        saved={() => {
          setDiscounting(null);
          setNotice(t("Zbritja u ruajt."));
          setRevision((v) => v + 1);
        }}
      />
    );
  if (paying)
    return (
      <PaymentEditor
        initialStudentId={id}
        initialLabel={name}
        close={() => setPaying(false)}
        saved={() => {
          setPaying(false);
          setNotice(t("Pagesa u ruajt."));
          setRevision((v) => v + 1);
        }}
      />
    );
  if (invoice)
    return (
      <InvoiceDialog
        id={invoice.id}
        pay={invoice.pay}
        user={{ role }}
        close={() => setInvoice(null)}
        saved={() => setRevision((v) => v + 1)}
      />
    );
  return (
    <div className="modal-backdrop">
      <section
        className="modal wide profile-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t("Profili · {0}", [name])}
      >
        <div className="modal-heading">
          <h2>
            {student ? t("Profili") : t("Historiku")} · {name}
          </h2>
          <button aria-label={t("Mbyll historikun")} onClick={close}>
            ×
          </button>
        </div>
        {error && <div className="error">{tm(error)}</div>}
        {notice && (
          <div className="success" role="status">
            {notice}
          </div>
        )}
        {student && (
          <>
            <dl className="invoice-facts">
              <div>
                <dt>{t("Datëlindja")}</dt>
                <dd>{date(student.birthDate)}</dd>
              </div>
              <div>
                <dt>{t("Statusi")}</dt>
                <dd>
                  <Badge status={student.status} />
                </dd>
              </div>
              <div>
                <dt>{t("Prindi / Kujdestari")}</dt>
                <dd>{student.parentName}</dd>
              </div>
              <div>
                <dt>{t("Telefoni")}</dt>
                <dd>{student.parentPhone}</dd>
              </div>
              {student.createdAt && (
                <div>
                  <dt>{t("Regjistruar më")}</dt>
                  <dd>{dateTime(student.createdAt)}</dd>
                </div>
              )}
            </dl>
            <div className="student-profile-actions">
              {createInvoice && (
                <button className="primary" onClick={createInvoice}>
                  {t("Regjistro faturën")}
                </button>
              )}
              {enroll && (
                <button className="secondary" onClick={enroll}>
                  {t("Regjistro në kurs / grup")}
                </button>
              )}
              {edit && (
                <button className="secondary" onClick={edit}>
                  {t("Ndrysho të dhënat")}
                </button>
              )}
            </div>
          </>
        )}
        {!data && !error && (
          <p role="status">{t("Duke ngarkuar historikun…")}</p>
        )}
        {data?.invoices && (
          <OutstandingMonths
            invoices={data.invoices.filter(
              (row) =>
                ["UNPAID", "PARTIAL"].includes(row.status) &&
                Number(row.amount) > Number(row.paidAmount),
            )}
            paySeveral={() => setPaying(true)}
            open={(row) =>
              setInvoice({
                id: row.id,
                pay: true,
              })
            }
          />
        )}
        {data?.missingInvoices?.total > 0 && (
          <section
            className="card missing-invoice-warning"
            aria-label={t("Muaj pa faturë")}
          >
            <h3>{t("Muaj pa faturë")}</h3>
            <MissingInvoiceMonths data={data.missingInvoices} />
          </section>
        )}
        {data?.invoices?.length > 0 && (
          <section className="profile-section">
            <h3>{t("Faturat")}</h3>
            {data.invoices
              .slice(0, allInvoices ? undefined : LIMIT)
              .map((i) => (
                <div className="profile-row" key={i.id}>
                  <div>
                    <button
                      className="text-button"
                      onClick={() => setInvoice({ id: i.id, pay: false })}
                    >
                      {monthLabel(i.period)}
                    </button>
                    <small>
                      {i.courseName} · {i.number}
                      {i.createdAt &&
                        ` · ${t("Lëshuar {0}", [dateTime(i.createdAt)])}`}
                    </small>
                  </div>
                  <span className={`invoice-state ${i.status.toLowerCase()}`}>
                    {invoiceStatuses[i.status]}
                  </span>
                  <strong>
                    {i.amount} €
                    {i.status === "PARTIAL" && (
                      <small>{t("paguar {0} €", [i.paidAmount])}</small>
                    )}
                  </strong>
                  <button
                    className="secondary"
                    aria-label={t("PDF për {0}", [i.number])}
                    onClick={() => document("invoices", i)}
                  >
                    PDF
                  </button>
                </div>
              ))}
            <ShowAll
              rows={data.invoices}
              all={allInvoices}
              show={() => setAllInvoices(true)}
            />
          </section>
        )}
        {data?.payments?.length > 0 && (
          <section className="profile-section">
            <h3>{t("Pagesat")}</h3>
            {data.payments
              .slice(0, allPayments ? undefined : LIMIT)
              .map((p) => (
                <div className="profile-row" key={p.id}>
                  <div>
                    <RegisteredDate day={p.paidAt} at={p.createdAt} />
                    <small>
                      {p.number} ·{" "}
                      {p.method === "CASH" ? t("Para të gatshme") : t("Bankë")}{" "}
                      · {p.user.name}
                    </small>
                  </div>
                  {p.reversedAt && (
                    <span className="invoice-state void">{t("Anuluar")}</span>
                  )}
                  <strong>{p.amount} €</strong>
                  <button
                    className="secondary"
                    aria-label={t("PDF për {0}", [p.number])}
                    onClick={() => document("payments", p)}
                  >
                    PDF
                  </button>
                </div>
              ))}
            <ShowAll
              rows={data.payments}
              all={allPayments}
              show={() => setAllPayments(true)}
            />
          </section>
        )}
        {data?.enrollments.length > 0 && (
          <section className="profile-section">
            <h3>{t("Kurset dhe regjistrimet")}</h3>
            {data.enrollments.map((e) => (
              <div className="profile-row" key={e.id}>
                <div>
                  {e.course.name} / {e.group.name}
                  <small>
                    {date(e.startDate)} →{" "}
                    {e.endDate ? date(e.endDate) : t("Pa afat")}
                    {e.createdAt &&
                      ` · ${t("regjistruar {0}", [dateTime(e.createdAt)])}`}
                    {e.monthlyPrice !== undefined &&
                      ` · ${euro(e.monthlyPrice)}${discountText(e) && ` · ${discountText(e)}`}`}
                  </small>
                </div>
                {canManageEnrollments && e.status === "ACTIVE" && (
                  <button
                    className="secondary"
                    onClick={() =>
                      setDiscounting({
                        ...e,
                        lastInvoiced: (data.invoices ?? [])
                          .filter(
                            (row) =>
                              row.enrollmentId === e.id &&
                              row.status !== "VOID",
                          )
                          .map((row) => row.period)
                          .sort()
                          .at(-1),
                      })
                    }
                  >
                    {Number(e.discount) > 0
                      ? t("Ndrysho zbritjen")
                      : t("Shto zbritje")}
                  </button>
                )}
                {canManageEnrollments &&
                  e.status === "ACTIVE" &&
                  e.startDate.slice(0, 10) <= calendarDay() &&
                  (!e.endDate || e.endDate.slice(0, 10) >= calendarDay()) && (
                    <button
                      className="secondary"
                      aria-label={t("Largo {0} nga {1}", [name, e.group.name])}
                      onClick={() => setEnding(e)}
                    >
                      {t("Largo nga grupi")}
                    </button>
                  )}
              </div>
            ))}
          </section>
        )}
        {student && <StudentExtras student={student} role={role} />}
        {canManageTasks && <AdminTasks studentId={id} />}
        <div className="modal-actions">
          <button className="secondary" onClick={close}>
            {t("Mbyll")}
          </button>
        </div>
      </section>
    </div>
  );
}
