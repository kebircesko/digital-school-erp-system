import { t } from "../services/i18n.js";
import { useState } from "react";
import { download } from "../services/api";
import { date, dateTime, euro, monthLabel } from "../services/format";
import { useFinanceList } from "../hooks/useFinanceList";
import RegisteredDate from "../components/RegisteredDate";
import ActionMenu from "../components/ActionMenu";
import CancelRecord from "../components/CancelRecord";
import {
  InvoiceDialog,
  invoiceStatuses,
  NewInvoiceDialog,
} from "../components/InvoiceDialog";
import {
  FilterTabs,
  Messages,
  MonthFilter,
  Pager,
  Totals,
} from "../components/ListParts";
import PaymentDeadline, { useSchoolDay } from "../components/PaymentDeadline";
import SortableHeader from "../components/SortableHeader";
import SortSelect from "../components/SortSelect";
import StudentLink from "../components/StudentLink";
const invoiceColumns = [
  ["studentName", "Nxënësi"],
  ["period", "Muaji"],
  ["dueDate", "Afati i pagesës"],
  ["balance", "Mbetja"],
  ["status", "Statusi"],
];
// Te e paguara afati s'ka më rëndësi; duhet dita kur u pagua.
const paidColumns = invoiceColumns.map((column) =>
  column[0] === "dueDate" ? ["lastPaidAt", "Paguar më"] : column,
);
const missingColumns = [
  ["studentName", "Nxënësi"],
  ["courseName", "Niveli"],
  ["period", "Muaji"],
];
export default function Finance({ user, initialSearch, initialStatus }) {
  const day = useSchoolDay();
  const list = useFinanceList(
    "invoices",
    initialSearch,
    [
      "createdAt",
      "lastPaidAt",
      "courseName",
      ...invoiceColumns.map(([key]) => key),
    ],
    initialStatus,
  );
  const { data, filters, sort } = list;
  const [notice, setNotice] = useState(""),
    [creating, setCreating] = useState(null),
    [invoice, setInvoice] = useState(null),
    [cancelling, setCancelling] = useState(null);
  const missing = filters.status === "MISSING";
  const paid = filters.status === "PAID";
  const columns = missing
    ? missingColumns
    : paid
      ? paidColumns
      : invoiceColumns;
  const filtered = Object.values(filters).some(Boolean);
  const counts = data?.statusCounts;
  function changeStatus(status) {
    if (status === filters.status) return;
    // Lista e muajve pa faturë ka kolona tjera.
    if ((status === "MISSING") !== missing) list.clear();
    list.setStatus(status);
  }
  async function pdf(row) {
    try {
      await download(`/invoices/${row.id}/pdf`, row.number + ".pdf", true);
    } catch (e) {
      list.setError(e.message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t("Faturat")}</h1>
          <p>
            {t("Gjej faturën, regjistro pagesën ose printoje nga një vend.")}
          </p>
        </div>
      </div>
      <Messages
        error={list.error}
        notice={notice}
        clearError={() => list.setError("")}
        clearNotice={() => setNotice("")}
      />
      {!missing && data && (
        <Totals
          label={t("Përmbledhja e faturave")}
          items={[
            [t("Totali i faturuar"), euro(data.totalAmount)],
            [t("Totali i paguar"), euro(data.totalPaid)],
            [
              t("Borxhi i mbetur"),
              euro(data.totalBalance),
              Number(data.totalBalance) > 0 ? "debt" : undefined,
            ],
          ]}
        />
      )}
      <section
        className={`card finance-list ${missing ? "missing-invoice-list" : "invoice-list"}`}
      >
        <div className="table-toolbar">
          <input
            aria-label={t("Kërko faturë ose pagesë")}
            placeholder={t("Kërko nxënësin ose numrin e faturës…")}
            value={filters.search}
            onChange={(e) => list.setFilter("search", e.target.value)}
          />
          <div className="month-range">
            <span>{t("Nga")}</span>
            <MonthFilter
              label={t("Nga muaji")}
              value={filters.periodFrom}
              onChange={(value) => list.setMonths(value, filters.periodTo)}
            />
            <span>{t("Deri")}</span>
            <MonthFilter
              label={t("Deri te muaji")}
              value={filters.periodTo}
              onChange={(value) => list.setMonths(filters.periodFrom, value)}
            />
          </div>
          <SortSelect
            label={t("Rendit faturat")}
            sort={sort}
            columns={columns}
            options={
              paid || filters.status === "PARTIAL"
                ? [["lastPaidAt:desc", "Paguar së fundi"]]
                : []
            }
            onChange={list.setSort}
          />
        </div>
        <FilterTabs
          label={t("Statusi i faturave")}
          value={filters.status}
          options={[
            [
              "",
              t("Të gjitha"),
              counts && Object.values(counts).reduce((a, b) => a + b, 0),
            ],
            ...["UNPAID", "PARTIAL", "PAID", "VOID"].map((key) => [
              key,
              invoiceStatuses[key],
              counts &&
                (counts[key] ?? 0) +
                  (list.wholeDebt && key === "UNPAID"
                    ? (counts.PARTIAL ?? 0)
                    : 0),
            ]),
            ["MISSING", t("Muaj pa faturë"), missing ? data?.total : undefined],
          ]}
          onChange={changeStatus}
        />
        {missing && (
          <p className="list-note">
            {t(
              "Për verifikim, pa u llogaritur si borxh. Kontrolloni datat e regjistrimit dhe pagesat jashtë sistemit para faturimit.",
            )}
          </p>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {columns.map(([key, label]) => (
                  <SortableHeader
                    key={key}
                    column={key}
                    label={t(label)}
                    sort={sort}
                    onSort={list.sortBy}
                  />
                ))}
                <th>{t("Veprimet")}</th>
              </tr>
            </thead>
            <tbody>
              {missing
                ? data?.items.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <StudentLink id={row.studentId}>
                          {row.studentName}
                        </StudentLink>
                      </td>
                      <td>
                        {row.courseName}
                        {row.groupName !== row.courseName && (
                          <small>{row.groupName}</small>
                        )}
                      </td>
                      <td>{monthLabel(row.period)}</td>
                      <td>
                        {user.role === "ADMIN" ? (
                          <button
                            className="secondary"
                            onClick={() => setCreating(row)}
                          >
                            {t("Krijo faturën")}
                          </button>
                        ) : (
                          t("Në pritje të adminit")
                        )}
                      </td>
                    </tr>
                  ))
                : data?.items.map((row) => (
                    <tr
                      key={row.id}
                      className={row.payFirst ? "waiting-month" : undefined}
                      onDoubleClick={() => setInvoice({ id: row.id })}
                    >
                      <td>
                        <StudentLink id={row.studentId}>
                          {row.studentName}
                        </StudentLink>
                        <small>
                          {row.number} · {row.courseName}
                        </small>
                      </td>
                      <td>
                        {monthLabel(row.period)}
                        {row.payFirst ? (
                          <button
                            type="button"
                            className="pay-first"
                            onClick={() =>
                              setInvoice({ id: row.payFirst.id, pay: true })
                            }
                          >
                            {t("Së pari paguaj {0}", [
                              monthLabel(row.payFirst.period),
                            ])}
                          </button>
                        ) : (
                          <small>
                            {t("Lëshuar {0}", [dateTime(row.createdAt)])}
                          </small>
                        )}
                      </td>
                      <td>
                        {paid ? (
                          row.lastPaidAt ? (
                            <RegisteredDate
                              day={row.lastPaidAt}
                              at={row.lastPaidRegisteredAt}
                            />
                          ) : (
                            "—"
                          )
                        ) : (
                          <>
                            {date(row.dueDate)}
                            <small>
                              <PaymentDeadline invoice={row} day={day} />
                            </small>
                          </>
                        )}
                      </td>
                      <td>
                        <strong className="money">
                          {euro(row.status === "VOID" ? 0 : row.balance)}
                        </strong>
                        <small>{t("nga {0}", [euro(row.amount)])}</small>
                      </td>
                      <td>
                        <span
                          className={`invoice-state ${row.status.toLowerCase()}`}
                        >
                          {invoiceStatuses[row.status]}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          {row.status !== "VOID" && Number(row.balance) > 0 ? (
                            <button
                              className="pay-invoice"
                              disabled={Boolean(row.payFirst)}
                              title={
                                row.payFirst
                                  ? t("Së pari paguaj {0}", [
                                      monthLabel(row.payFirst.period),
                                    ])
                                  : undefined
                              }
                              onClick={() =>
                                setInvoice({ id: row.id, pay: true })
                              }
                            >
                              {t("Paguaj")}
                            </button>
                          ) : (
                            <button
                              className="secondary"
                              onClick={() => setInvoice({ id: row.id })}
                            >
                              {t("Hap")}
                            </button>
                          )}
                          <ActionMenu
                            label={t("Veprime për {0}", [row.number])}
                            items={[
                              {
                                label: t("Hap faturën"),
                                run: () => setInvoice({ id: row.id }),
                              },
                              {
                                label: t("PDF / Printo"),
                                run: () => pdf(row),
                              },
                              // Edhe fatura 0 € (e mbyllur pa pagesë) mund të anulohet.
                              user.role === "ADMIN" &&
                                row.status !== "VOID" &&
                                Number(row.paidAmount) === 0 && {
                                  label: t("Anulo"),
                                  danger: true,
                                  run: () => setCancelling(row),
                                },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        {!data && !list.error && (
          <p className="empty" role="status">
            {t("Duke ngarkuar…")}
          </p>
        )}
        {data && !data.items.length && (
          <div className="empty">
            <p>
              {missing && !filters.search && !filters.period
                ? t("Asnjë muaj pa faturë. Gjithçka është në rregull.")
                : t("Nuk ka regjistrime për këto filtra.")}
            </p>
            {filtered && (
              <button
                className="secondary"
                onClick={() => {
                  if (missing) list.clear();
                  list.clearFilters();
                }}
              >
                {t("Pastro kërkimin dhe filtrat")}
              </button>
            )}
          </div>
        )}
        <Pager data={data} page={list.page} setPage={list.setPage} />
      </section>
      {creating && (
        <NewInvoiceDialog
          initialStudent={creating.student}
          initialPeriod={creating.period}
          initialCourseId={creating.courseId}
          close={() => setCreating(null)}
          created={(created) => {
            setCreating(null);
            setInvoice({ id: created.id, pay: true });
            list.reload();
          }}
        />
      )}
      {invoice && (
        <InvoiceDialog
          {...invoice}
          user={user}
          close={() => setInvoice(null)}
          saved={list.reload}
        />
      )}
      {cancelling && (
        <CancelRecord
          path={`/invoices/${cancelling.id}/void`}
          number={cancelling.number}
          close={() => setCancelling(null)}
          done={() => {
            setCancelling(null);
            setNotice(t("Fatura u anulua dhe mbetet në historik."));
          }}
        >
          <p>{t("Fatura ruhet në historik dhe hiqet nga detyrimet.")}</p>
          <p>
            {t(
              "Pas anulimit, muaji del përsëri te “Përgatit faturat” dhe mund të lëshoni faturë të re.",
            )}
          </p>
        </CancelRecord>
      )}
    </>
  );
}
