import DateInput from "../components/DateInput";
import { t } from "../services/i18n.js";
import { useState, useEffect } from "react";
import { api, download } from "../services/api";
import Lookup from "../components/Lookup";
import { FilterTabs, Messages, Totals } from "../components/ListParts";
import IncomeChart from "../components/IncomeChart";
import StudentLink from "../components/StudentLink";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";
import { calendarDay, date, euro } from "../services/format";

const PAGE = 50;
const presetStart = (mode) => {
  const today = calendarDay();
  return mode === "day"
    ? today
    : mode === "year"
      ? today.slice(0, 4) + "-01-01"
      : today.slice(0, 7) + "-01";
};
const methodName = (value) =>
  value === "CASH"
    ? t("Para të gatshme")
    : value === "BANK"
      ? t("Bankë")
      : value;
// Raporti i arkëtimeve: periudha, totali, ndarja dhe pagesat.
export default function Reports({ initialPreset = "month" }) {
  const updates = useSchoolUpdates();
  const [from, setFrom] = useState(() => presetStart(initialPreset)),
    [to, setTo] = useState(calendarDay),
    [custom, setCustom] = useState(false),
    [courseId, setCourseId] = useState(""),
    [groupId, setGroupId] = useState(""),
    [method, setMethod] = useState(""),
    [data, setData] = useState(null),
    [visible, setVisible] = useState(PAGE),
    [error, setError] = useState("");
  const invalid = !from || !to || from > to;
  const params = new URLSearchParams({
    from,
    to,
    ...(courseId ? { courseId } : {}),
    ...(groupId ? { groupId } : {}),
    ...(method ? { method } : {}),
  }).toString();
  useEffect(() => setVisible(PAGE), [params]);
  useEffect(() => {
    setError("");
    if (invalid) {
      setData(null);
      return;
    }
    const controller = new AbortController();
    api(`/reports/financial?${params}`, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (controller.signal.aborted) return;
        // Shifrat e vjetra nuk i takojnë kësaj periudhe.
        setData(null);
        setError(e.message);
      });
    return () => controller.abort();
  }, [params, invalid, updates]);
  async function exportFile(type) {
    try {
      await download(
        `/reports/financial.${type}?${params}`,
        `raport-financiar.${type}`,
        type === "pdf",
      );
    } catch (e) {
      setError(e.message);
    }
  }
  const active =
    !custom && to === calendarDay()
      ? ["day", "month", "year"].find((mode) => presetStart(mode) === from)
      : undefined;
  function choose(mode) {
    setCustom(mode === "custom");
    if (mode === "custom") return;
    setTo(calendarDay());
    setFrom(presetStart(mode));
  }
  const filtered = Boolean(courseId || groupId || method);
  const byMethod = (name) =>
    data?.methods.find((row) => row.name === name)?.amount ?? 0;
  const rows = data ? [...data.rows].reverse() : [];
  return (
    <div className="reports-page">
      <div className="page-heading">
        <div>
          <h1>{t("Raportet financiare")}</h1>
          <p>{t("Sa është arkëtuar, prej kujt dhe për cilin kurs.")}</p>
        </div>
        <div className="button-row">
          <button
            className="secondary"
            disabled={invalid}
            onClick={() => exportFile("xlsx")}
          >
            {t("Eksporto Excel")}
          </button>
          <button
            className="secondary"
            disabled={invalid}
            onClick={() => exportFile("pdf")}
          >
            {t("PDF / Printo")}
          </button>
        </div>
      </div>
      <Messages error={error} clearError={() => setError("")} />
      <section
        className="card report-filters"
        aria-label={t("Filtrat e raportit")}
      >
        <div className="report-period">
          <FilterTabs
            label={t("Periudha")}
            value={active ?? "custom"}
            options={[
              ["day", t("Sot")],
              ["month", t("Ky muaj")],
              ["year", t("Ky vit")],
              ["custom", t("Zgjidh datat")],
            ]}
            onChange={choose}
          />
          {!active && (
            <div className="report-dates">
              <label>
                {t("Nga data")}
                <DateInput
                  value={from}
                  onChange={(e) => {
                    setCustom(true);
                    setFrom(e.target.value);
                  }}
                />
              </label>
              <label>
                {t("Deri më")}
                <DateInput
                  value={to}
                  onChange={(e) => {
                    setCustom(true);
                    setTo(e.target.value);
                  }}
                />
              </label>
            </div>
          )}
        </div>
        {invalid && (
          <p className="field-error" role="alert">
            {t("Data e fillimit duhet të jetë para përfundimit.")}
          </p>
        )}
        <div className="report-filter-grid">
          <Lookup
            endpoint="/courses"
            label={t("Kursi")}
            emptyLabel={t("Të gjitha kurset")}
            value={courseId}
            onChange={(id) => {
              setCourseId(id);
              setGroupId("");
            }}
          />
          <Lookup
            key={courseId}
            endpoint={"/groups" + (courseId ? "?courseId=" + courseId : "")}
            label={t("Grupi")}
            emptyLabel={t("Të gjitha grupet")}
            value={groupId}
            onChange={setGroupId}
          />
          <label>
            {t("Metoda")}
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="">{t("Të gjitha metodat")}</option>
              <option value="CASH">{t("Para të gatshme")}</option>
              <option value="BANK">{t("Bankë")}</option>
            </select>
          </label>
        </div>
        {filtered && (
          <button
            className="text-button"
            onClick={() => {
              setCourseId("");
              setGroupId("");
              setMethod("");
            }}
          >
            {t("Pastro filtrat")}
          </button>
        )}
      </section>
      {data && (
        <Totals
          label={t("Totali i arkëtuar")}
          items={[
            [
              from === to
                ? t("Arkëtuar më {0}", [date(from)])
                : t("Arkëtuar {0} – {1}", [date(from), date(to)]),
              euro(data.total),
            ],
            ...(method
              ? []
              : [
                  [t("Para të gatshme"), euro(byMethod("CASH"))],
                  [t("Bankë"), euro(byMethod("BANK"))],
                ]),
          ]}
        />
      )}
      {!data && !error && !invalid && (
        <p className="empty" role="status">
          {t("Duke ngarkuar…")}
        </p>
      )}
      {data?.rows.length > 0 && (
        <div className="report-breakdowns">
          {[
            ["courses", t("Sipas kursit")],
            ["groups", t("Sipas grupit")],
          ].map(([key, title]) => (
            <Breakdown key={key} title={title} rows={data[key]} />
          ))}
        </div>
      )}
      {data && (
        <section className="card finance-list report-payments">
          <div className="card-heading">
            <h2>{t("Historiku i arkëtimeve")}</h2>
          </div>
          <div className="table-scroll stacked-table">
            <table>
              <thead>
                <tr>
                  <th>{t("Data")}</th>
                  <th>{t("Nxënësi")}</th>
                  <th>{t("Kursi / Grupi")}</th>
                  <th>{t("Metoda")}</th>
                  <th>{t("Shuma")}</th>
                  <th>{t("Përdoruesi")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, visible).map((r) => (
                  <tr key={r.payment + r.invoice}>
                    <td data-label={t("Data")}>{date(r.date)}</td>
                    <td data-label={t("Nxënësi")}>
                      <div>
                        <StudentLink id={r.studentId}>{r.student}</StudentLink>
                        <small>
                          {r.payment} · {r.invoice}
                        </small>
                      </div>
                    </td>
                    <td data-label={t("Kursi / Grupi")}>
                      <div>
                        {r.course}
                        <small>{r.group}</small>
                      </div>
                    </td>
                    <td data-label={t("Metoda")}>{methodName(r.method)}</td>
                    <td data-label={t("Shuma")}>
                      <strong className="money">{euro(r.amount)}</strong>
                    </td>
                    <td data-label={t("Përdoruesi")}>{r.user}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length && (
            <div className="empty">{t("Nuk ka pagesa në këtë periudhë.")}</div>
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
      )}
      <IncomeChart />
    </div>
  );
}
function Breakdown({ title, rows }) {
  const [all, setAll] = useState(false);
  const sorted = [...rows].sort((a, b) => Number(b.amount) - Number(a.amount));
  return (
    <section className="card breakdown">
      <h2>{title}</h2>
      <div className="report-breakdown-list">
        {sorted.slice(0, all ? undefined : 6).map((r) => (
          <div className="legend" key={r.id ?? r.name}>
            <span>{r.name}</span>
            <strong>{euro(r.amount)}</strong>
          </div>
        ))}
      </div>
      {sorted.length > 6 && (
        <button className="text-button" onClick={() => setAll(!all)}>
          {all
            ? t("Shfaq më pak")
            : t("Shfaq të gjitha ({0})", [sorted.length])}
        </button>
      )}
    </section>
  );
}
