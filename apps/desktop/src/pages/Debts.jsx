import { useEffect, useMemo, useState } from "react";
import { t } from "../services/i18n.js";
import { api, download } from "../services/api";
import { date, euro, monthLabel, paymentDeadline } from "../services/format";
import {
  rememberedFilters,
  useRememberFilters,
} from "../hooks/useRememberedFilters";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";
import ActionMenu from "../components/ActionMenu";
import { InvoiceDialog, NewInvoiceDialog } from "../components/InvoiceDialog";
import {
  FilterTabs,
  Messages,
  MonthFilter,
  Totals,
} from "../components/ListParts";
import LevelSelect from "../components/LevelSelect";
import { PaymentEditor } from "../components/PaymentEditor";
import { useSchoolDay } from "../components/PaymentDeadline";
import StudentLink from "../components/StudentLink";
import { debtMessage, WhatsAppDialog } from "../components/WhatsAppReminder";

const PAGE = 50;
const orders = {
  oldest: (a, b) => a.oldestDue.localeCompare(b.oldestDue),
  amount: (a, b) => Number(b.amount) - Number(a.amount),
  name: (a, b) => a.studentName.localeCompare(b.studentName, "sq"),
};
// Kush ka borxh, për cilët muaj, dhe pagesa me një klikim.
export default function Debts({ user, initialStatus }) {
  const updates = useSchoolUpdates();
  const day = useSchoolDay();
  const [saved] = useState(() => rememberedFilters("debts", !initialStatus));
  const [search, setSearch] = useState(saved.search ?? ""),
    [query, setQuery] = useState(search.trim()),
    [status, setStatus] = useState(saved.status ?? initialStatus ?? ""),
    [period, setPeriod] = useState(saved.period ?? ""),
    [groupId, setGroupId] = useState(saved.groupId ?? ""),
    [order, setOrder] = useState(orders[saved.order] ? saved.order : "oldest"),
    [showFilters, setShowFilters] = useState(Boolean(saved.groupId));
  const [data, setData] = useState(null),
    [visible, setVisible] = useState(PAGE),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [paying, setPaying] = useState(null),
    [invoice, setInvoice] = useState(null),
    [creating, setCreating] = useState(null),
    [messaging, setMessaging] = useState(null);
  useRememberFilters("debts", {
    search,
    status,
    period,
    groupId,
    order,
  });
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const params = new URLSearchParams(
    Object.entries({ search: query, status, period, groupId }).filter(
      ([, value]) => value,
    ),
  ).toString();
  useEffect(() => {
    const controller = new AbortController();
    api(`/reports/debts?${params}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setError("");
        setData(result);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [params, updates]);
  useEffect(() => setVisible(PAGE), [params, order]);
  const rows = useMemo(
    () =>
      data
        ? [...data.items].sort(
            (a, b) => orders[order](a, b) || orders.name(a, b),
          )
        : [],
    [data, order],
  );
  const filtered = Boolean(params);
  function clear() {
    setSearch("");
    setQuery("");
    setStatus("");
    setPeriod("");
    setGroupId("");
  }
  async function exportFile(type) {
    try {
      await download(
        `/reports/debts.${type}?${params}`,
        `borxhet.${type}`,
        type === "pdf",
      );
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <div className="debts-page">
      <div className="page-heading">
        <div>
          <h1>{t("Borxhet e nxënësve")}</h1>
          <p>{t("Kush ka mbetur pa paguar dhe për cilët muaj.")}</p>
        </div>
        <div className="button-row">
          <button className="secondary" onClick={() => exportFile("xlsx")}>
            {t("Eksporto Excel")}
          </button>
          <button className="secondary" onClick={() => exportFile("pdf")}>
            {t("PDF / Printo")}
          </button>
        </div>
      </div>
      <Messages
        error={error}
        notice={notice}
        clearError={() => setError("")}
        clearNotice={() => setNotice("")}
      />
      {data && (
        <Totals
          label={t("Përmbledhja e borxheve")}
          items={[
            [
              t("Borxhi total"),
              euro(data.total),
              Number(data.total) > 0 ? "debt" : undefined,
            ],
            [t("Prej tyre me vonesë"), euro(data.overdue ?? 0)],
            [t("Nxënës me borxh"), data.items.length],
          ]}
        />
      )}
      <section className="card finance-list debt-list">
        <div className="table-toolbar">
          <input
            aria-label={t("Kërko nxënës me borxh")}
            placeholder={t("Kërko nxënësin ose numrin e faturës…")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <MonthFilter
            label={t("Muaji i faturimit")}
            value={period}
            onChange={setPeriod}
          />
          <select
            aria-label={t("Rendit borxhet")}
            value={order}
            onChange={(e) => setOrder(e.target.value)}
          >
            <option value="oldest">{t("Borxhi më i vjetër")}</option>
            <option value="amount">{t("Shuma më e madhe")}</option>
            <option value="name">{t("Emri A–Zh")}</option>
          </select>
        </div>
        <div className="debt-filters">
          <FilterTabs
            label={t("Afati i borxhit")}
            value={status}
            options={[
              ["", t("Të gjitha")],
              ["OVERDUE", t("Me vonesë")],
              ["UPCOMING", t("Ende brenda afatit")],
            ]}
            onChange={setStatus}
          />
          <div className="button-row">
            <button
              className="text-button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
            >
              {t("Niveli")}
              {groupId ? " •" : ""}
            </button>
            {filtered && (
              <button className="text-button" onClick={clear}>
                {t("Pastro filtrat")}
              </button>
            )}
          </div>
        </div>
        {showFilters && (
          <div className="form-grid debt-course-filters">
            <LevelSelect
              emptyLabel={t("Të gjitha nivelet")}
              value={groupId}
              onChange={setGroupId}
            />
          </div>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t("Nxënësi")}</th>
                <th>{t("Muajt e papaguar")}</th>
                <th>{t("Afati më i vjetër")}</th>
                <th>{t("Borxhi")}</th>
                <th>{t("Veprimet")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, visible).map((row) => (
                <tr key={row.studentId}>
                  <td>
                    <StudentLink id={row.studentId}>
                      {row.studentName}
                    </StudentLink>
                    <small>
                      {[row.parentName, row.parentPhone]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                    {row.missing &&
                      (user.role === "ADMIN" ? (
                        <button
                          className="text-button debt-missing"
                          title={t("Regjistro faturën")}
                          onClick={() => setCreating(row.missing)}
                        >
                          {t("{0} muaj pa faturë", [row.missing.total])}
                        </button>
                      ) : (
                        <small className="debt-missing">
                          {t("{0} muaj pa faturë", [row.missing.total])}
                        </small>
                      ))}
                  </td>
                  <td>
                    <div className="paid-months">
                      {row.invoices.map((item) => (
                        <button
                          key={item.id}
                          className={
                            paymentDeadline(item, day)?.days < 0 ? "late" : ""
                          }
                          title={`${item.number} · ${item.courseName}`}
                          aria-label={`${item.number} · ${monthLabel(item.period)} · ${item.courseName}`}
                          onClick={() => setInvoice({ id: item.id })}
                        >
                          {monthLabel(item.period)}
                          {row.invoices.length > 1 &&
                            ` · ${euro(item.balance)}`}
                        </button>
                      ))}
                    </div>
                  </td>
                  <td>
                    {date(row.oldestDue)}
                    <small>
                      <DebtAge row={row} day={day} />
                    </small>
                  </td>
                  <td>
                    <strong className="money">{euro(row.amount)}</strong>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="pay-invoice"
                        onClick={() =>
                          setInvoice({ id: row.invoices[0].id, pay: true })
                        }
                      >
                        {t("Paguaj")}
                      </button>
                      <ActionMenu
                        label={t("Veprime për {0}", [row.studentName])}
                        items={[
                          // Me filtër rreshti mund të mos i tregojë krejt muajt.
                          (row.invoices.length > 1 || filtered) && {
                            label: t("Paguaj disa muaj bashkë"),
                            run: () => setPaying(row),
                          },
                          {
                            label: t("Kujtesë WhatsApp"),
                            run: () => setMessaging(row),
                          },
                          ...row.invoices.slice(0, 6).map((item) => ({
                            key: item.id,
                            label: t("Hap faturën {0}", [
                              monthLabel(item.period),
                            ]),
                            run: () => setInvoice({ id: item.id }),
                          })),
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data && !error && (
          <p className="empty" role="status">
            {t("Duke ngarkuar…")}
          </p>
        )}
        {data && !rows.length && (
          <div className="empty">
            <p>
              {filtered
                ? t("Nuk ka borxhe për këto filtra.")
                : t("Askush nuk ka borxh. Gjithçka është paguar.")}
            </p>
            {filtered && (
              <button className="secondary" onClick={clear}>
                {t("Pastro kërkimin dhe filtrat")}
              </button>
            )}
          </div>
        )}
        {rows.length > visible && (
          <div className="pagination">
            <span>{t("Shfaqen {0} nga {1}", [visible, rows.length])}</span>
            <button
              className="secondary"
              onClick={() => setVisible(visible + PAGE)}
            >
              {t("Shfaq më shumë")}
            </button>
          </div>
        )}
      </section>
      {paying && (
        <PaymentEditor
          initialStudentId={paying.studentId}
          initialLabel={paying.studentName}
          close={() => setPaying(null)}
          saved={() => {
            setPaying(null);
            setNotice(t("Pagesa u regjistrua."));
          }}
        />
      )}
      {invoice && (
        <InvoiceDialog
          {...invoice}
          user={user}
          close={() => setInvoice(null)}
        />
      )}
      {creating && (
        <NewInvoiceDialog
          initialStudent={creating.student}
          initialPeriod={creating.period}
          initialCourseId={creating.courseId}
          close={() => setCreating(null)}
          created={(created) => {
            setCreating(null);
            setInvoice({ id: created.id, pay: true });
          }}
        />
      )}
      {messaging && (
        <WhatsAppDialog
          name={messaging.studentName}
          phone={messaging.parentPhone}
          message={debtMessage(messaging)}
          close={() => setMessaging(null)}
        />
      )}
    </div>
  );
}
function DebtAge({ row, day }) {
  const deadline = paymentDeadline(
    { status: "UNPAID", dueDate: row.oldestDue },
    day,
  );
  return deadline ? (
    <span className={`payment-deadline ${deadline.tone}`}>
      {deadline.label}
    </span>
  ) : null;
}
