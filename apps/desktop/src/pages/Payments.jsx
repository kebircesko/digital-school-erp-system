import { t } from "../services/i18n.js";
import { useState } from "react";
import { Plus } from "lucide-react";
import { download } from "../services/api";
import { dateTime, euro, monthLabel } from "../services/format";
import { useFinanceList } from "../hooks/useFinanceList";
import RegisteredDate from "../components/RegisteredDate";
import ActionMenu from "../components/ActionMenu";
import CancelRecord from "../components/CancelRecord";
import { InvoiceDialog } from "../components/InvoiceDialog";
import {
  FilterTabs,
  Messages,
  MonthFilter,
  Pager,
  Totals,
} from "../components/ListParts";
import { PaymentEditor } from "../components/PaymentEditor";
import SortableHeader from "../components/SortableHeader";
import SortSelect from "../components/SortSelect";
import StudentLink from "../components/StudentLink";
const columns = [
  ["studentName", "Nxënësi"],
  ["paidAt", "Data e pagesës"],
  ["amount", "Shuma"],
];
export default function Payments({ user, initialSearch }) {
  const list = useFinanceList("payments", initialSearch, [
    "createdAt",
    ...columns.map(([key]) => key),
  ]);
  const { data, filters, sort } = list;
  const [notice, setNotice] = useState(""),
    [cancelling, setCancelling] = useState(null),
    [invoice, setInvoice] = useState(null),
    [paying, setPaying] = useState(false);
  const filtered = Object.values(filters).some(Boolean);
  async function receipt(row) {
    try {
      await download(`/payments/${row.id}/pdf`, row.number + ".pdf", true);
    } catch (e) {
      list.setError(e.message);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t("Pagesat")}</h1>
          <p>{t("Paratë e pranuara dhe muajt që i mbulojnë.")}</p>
        </div>
        <button className="primary" onClick={() => setPaying(true)}>
          <Plus size={16} />
          {t("Regjistro pagesë")}
        </button>
      </div>
      <Messages
        error={list.error}
        notice={notice}
        clearError={() => list.setError("")}
        clearNotice={() => setNotice("")}
      />
      {data?.totals && (
        <Totals
          label={t("Përmbledhja e pagesave")}
          items={[
            [
              filters.period
                ? t("Pranuar në {0}", [monthLabel(filters.period)])
                : t("Pranuar gjithsej"),
              euro(data.totals.all),
            ],
            [t("Para të gatshme"), euro(data.totals.cash)],
            [t("Bankë"), euro(data.totals.bank)],
          ]}
        />
      )}
      <section className="card finance-list payment-list">
        <div className="table-toolbar">
          <input
            aria-label={t("Kërko faturë ose pagesë")}
            placeholder={t("Kërko nxënësin ose numrin e pagesës…")}
            value={filters.search}
            onChange={(e) => list.setFilter("search", e.target.value)}
          />
          <MonthFilter
            label={t("Muaji kur është paguar")}
            value={filters.period}
            onChange={(value) => list.setFilter("period", value)}
          />
          <SortSelect
            label={t("Rendit pagesat")}
            sort={sort}
            columns={columns}
            onChange={list.setSort}
          />
        </div>
        <FilterTabs
          label={t("Mënyra e pagesës")}
          value={filters.method}
          options={[
            ["", t("Të gjitha")],
            ["CASH", t("Para të gatshme")],
            ["BANK", t("Bankë")],
          ]}
          onChange={(value) => list.setFilter("method", value)}
        />
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <SortableHeader
                  column="studentName"
                  label={t("Nxënësi")}
                  sort={sort}
                  onSort={list.sortBy}
                />
                <th>{t("Për muajt")}</th>
                <SortableHeader
                  column="paidAt"
                  label={t("Data e pagesës")}
                  sort={sort}
                  onSort={list.sortBy}
                />
                <SortableHeader
                  column="amount"
                  label={t("Shuma")}
                  sort={sort}
                  onSort={list.sortBy}
                />
                <th>{t("Veprimet")}</th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((row) => (
                <tr
                  key={row.id}
                  className={row.reversedAt ? "cancelled-row" : undefined}
                >
                  <td>
                    <StudentLink id={row.studentId ?? row.student?.id}>
                      {row.studentName ??
                        `${row.student.firstName} ${row.student.lastName}`}
                    </StudentLink>
                    <small>{row.number}</small>
                  </td>
                  <td>
                    <div className="paid-months">
                      {(row.allocations ?? []).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          title={`${a.invoice.number} · ${a.invoice.courseName} · ${euro(a.amount)}`}
                          onClick={() => setInvoice(a.invoiceId)}
                        >
                          {monthLabel(a.invoice.period)}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td>
                    <RegisteredDate day={row.paidAt} at={row.createdAt} />
                    <small>
                      {row.method === "CASH"
                        ? t("Para të gatshme")
                        : t("Bankë")}{" "}
                      · {row.user.name}
                    </small>
                  </td>
                  <td>
                    <strong className="money">{euro(row.amount)}</strong>
                    {row.reversedAt && (
                      <small>
                        <span className="invoice-state void">
                          {t("Anuluar")}
                        </span>
                        {dateTime(row.reversedAt)} · {row.reverseReason}
                      </small>
                    )}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="secondary"
                        aria-label={t("Dëftesa për {0}", [row.number])}
                        onClick={() => receipt(row)}
                      >
                        {t("Dëftesa")}
                      </button>
                      {user.role === "ADMIN" && !row.reversedAt && (
                        <ActionMenu
                          label={t("Veprime për {0}", [row.number])}
                          items={[
                            {
                              label: t("Anulo"),
                              danger: true,
                              run: () => setCancelling(row),
                            },
                          ]}
                        />
                      )}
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
              {filtered
                ? t("Nuk ka regjistrime për këto filtra.")
                : t("Ende nuk ka pagesa.")}
            </p>
            {filtered && (
              <button className="secondary" onClick={list.clearFilters}>
                {t("Pastro kërkimin dhe filtrat")}
              </button>
            )}
          </div>
        )}
        <Pager data={data} page={list.page} setPage={list.setPage} />
      </section>
      {paying && (
        <PaymentEditor
          close={() => setPaying(false)}
          saved={() => {
            setPaying(false);
            setNotice(t("Pagesa u ruajt."));
          }}
        />
      )}
      {invoice && (
        <InvoiceDialog
          id={invoice}
          user={user}
          close={() => setInvoice(null)}
          saved={list.reload}
        />
      )}
      {cancelling && (
        <CancelRecord
          path={`/payments/${cancelling.id}/reverse`}
          number={cancelling.number}
          close={() => setCancelling(null)}
          done={() => {
            setCancelling(null);
            setNotice(t("Pagesa u anulua. Borxhi u kthye te faturat."));
          }}
        >
          <p>{t("Shuma do të hiqet nga faturat; pagesa ruhet në historik.")}</p>
        </CancelRecord>
      )}
    </>
  );
}
