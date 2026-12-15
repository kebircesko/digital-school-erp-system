import StudentExtras from "./StudentExtras";
import Badge from "./Badge";
import { t, tm } from "../services/i18n.js";
import { useEffect, useState } from "react";
import { useDialog } from "../hooks/useDialog";
import { api, download } from "../services/api";
import { InvoiceDialog } from "./InvoiceDialog";
import OutstandingMonths from "./OutstandingMonths";
import AdminTasks from "./AdminTasks";
import { calendarDay, date } from "../services/format";
import EndEnrollmentDialog from "./EndEnrollmentDialog";
import MissingInvoiceMonths from "./MissingInvoiceMonths";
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
  useDialog(close, false, !invoice && !ending);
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
  if (invoice)
    return (
      <InvoiceDialog
        id={invoice.id}
        pay={invoice.pay}
        close={() => setInvoice(null)}
        saved={() => setRevision((v) => v + 1)}
      />
    );
  return (
    <div className="modal-backdrop">
      <section
        className="modal wide"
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
            </dl>
            <StudentExtras student={student} role={role} />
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
        {canManageTasks && <AdminTasks studentId={id} />}
        <h3 className="section-label">{t("Kurset dhe regjistrimet")}</h3>
        {data?.enrollments.map((e) => (
          <div className="history-row" key={e.id}>
            <strong>
              {e.course.name} / {e.group.name}
            </strong>
            <small>
              {e.startDate.slice(0, 10)} →{" "}
              {e.endDate?.slice(0, 10) ?? t("Pa afat")}
            </small>
            {e.monthlyPrice !== undefined && (
              <span>
                {e.monthlyPrice}
                {t(" € · Zbritja ")}
                {e.discount} €
              </span>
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
        {data?.invoices && (
          <>
            <h3 className="section-label">{t("Faturat dhe detyrimet")}</h3>
            {data.invoices.map((i) => (
              <div className="history-row" key={i.id}>
                <button
                  className="text-button"
                  onClick={() =>
                    setInvoice({
                      id: i.id,
                      pay: false,
                    })
                  }
                >
                  {i.number} · {i.period}
                </button>
                <button
                  className="text-button"
                  onClick={() => document("invoices", i)}
                >
                  {t("PDF / Printo")}
                </button>
                <span>
                  {i.amount}
                  {t(" € · Paguar ")}
                  {i.paidAmount} €
                </span>
                {["UNPAID", "PARTIAL"].includes(i.status) &&
                  Number(i.amount) > Number(i.paidAmount) && (
                    <button
                      className="primary"
                      onClick={() =>
                        setInvoice({
                          id: i.id,
                          pay: true,
                        })
                      }
                    >
                      {t("Paguaj")}
                    </button>
                  )}
              </div>
            ))}
          </>
        )}
        {data?.payments && (
          <>
            <h3 className="section-label">{t("Pagesat")}</h3>
            {data.payments.map((p) => (
              <div className="history-row" key={p.id}>
                <button
                  className="text-button"
                  onClick={() => document("payments", p)}
                >
                  {p.number}
                  {t(" · PDF")}
                </button>
                <span>
                  {p.amount} € ·{" "}
                  {p.method === "CASH" ? t("Para të gatshme") : t("Bankë")} ·{" "}
                  {p.user.name}
                  {p.reversedAt ? " · Anuluar" : ""}
                </span>
              </div>
            ))}
          </>
        )}
        <div className="modal-actions">
          <button className="secondary" onClick={close}>
            {t("Mbyll")}
          </button>
        </div>
      </section>
    </div>
  );
}
