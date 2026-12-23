import DateInput from "../components/DateInput";
import { useState, useEffect, useRef } from "react";
import { t } from "../services/i18n.js";
import { api } from "../services/api";
import { calendarDay, date, dateTime, euro } from "../services/format";
import { moneyCents, centsMoney, moneyInput } from "../services/money.mjs";
import { Messages, Totals } from "../components/ListParts";
import { useSchoolUpdates } from "../hooks/useSchoolUpdates";

export default function CashClose() {
  const [day, setDay] = useState(calendarDay),
    [data, setData] = useState(null),
    [error, setError] = useState("");
  const [opening, setOpening] = useState("0.00"),
    [counted, setCounted] = useState(""),
    [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0),
    [notice, setNotice] = useState("");
  const initialized = useRef("");
  const updates = useSchoolUpdates();
  useEffect(() => {
    const controller = new AbortController();
    // Formulari mbetet gjatë rifreskimit; fshihet vetëm kur ndërrohet dita.
    setData((previous) => (previous?.day === day ? previous : null));
    api(`/admin-tools/cash?day=${day}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setData({ ...result, day });
        if (initialized.current !== day) {
          initialized.current = day;
          setOpening(
            result.history[0]?.openingCash ??
              result.previous?.countedCash ??
              "0.00",
          );
          setCounted(result.history[0]?.countedCash ?? "");
          setNotes("");
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [day, revision, updates]);
  const openingCents = moneyCents(opening),
    countedCents = moneyCents(counted);
  const expected =
    data && openingCents !== null
      ? openingCents + moneyCents(data.cashTotal)
      : null;
  const difference =
    countedCents !== null && expected !== null ? countedCents - expected : null;
  const closed = Boolean(data?.history.length);
  const reasonNeeded = closed || (difference !== null && difference !== 0n);
  async function close(e) {
    e.preventDefault();
    if (!data) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("/admin-tools/cash/close", {
        method: "POST",
        body: JSON.stringify({
          day,
          openingCash: opening,
          countedCash: counted,
          notes,
          fingerprint: data.fingerprint,
          revision: data.history[0]?.revision ?? 0,
        }),
      });
      setNotice(t("Mbyllja e arkës u ruajt."));
      initialized.current = "";
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e.message);
      // Pagesat ndryshuan ndërkohë: merren shumat e reja, numërimi ruhet.
      setRevision((v) => v + 1);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{t("Mbyllja ditore e arkës")}</h1>
          <p>
            {t("Numëroni paratë në arkë dhe krahasojini me pagesat e ditës.")}
          </p>
        </div>
        <label className="cash-date">
          {t("Data")}
          <DateInput
            required
            max={calendarDay()}
            disabled={busy}
            value={day}
            onChange={(e) => {
              if (e.target.value) {
                setDay(e.target.value);
                setNotice("");
                setError("");
              }
            }}
          />
        </label>
      </div>
      <Messages
        error={error}
        notice={notice}
        clearError={() => setError("")}
        clearNotice={() => setNotice("")}
      />
      {!data && error && (
        <button
          className="secondary"
          onClick={() => {
            setError("");
            setRevision((v) => v + 1);
          }}
        >
          {t("Provo përsëri")}
        </button>
      )}
      {!data && !error && (
        <p className="empty" role="status">
          {t("Duke ngarkuar…")}
        </p>
      )}
      {data && (
        <>
          {data.changedSinceClose && (
            <p className="duplicate-warning" role="alert">
              {t(
                "Pagesat kanë ndryshuar pas mbylljes. Kontrolloni dhe ruani një korrigjim.",
              )}
            </p>
          )}
          <Totals
            label={t("Pagesat e ditës")}
            items={[
              [t("Para të gatshme"), euro(data.cashTotal)],
              [t("Bankë"), euro(data.bankTotal)],
              [t("Totali i pagesave"), euro(data.total)],
              [t("Numri i pagesave"), data.paymentCount],
            ]}
          />
          <form className="card cash-form" onSubmit={close}>
            <fieldset disabled={busy} className="workflow-fields">
              <label className="cash-line">
                <span>
                  {t("Cash në fillim të ditës")}
                  {data.previous && (
                    <small>
                      {t("Nga mbyllja e datës {0}: {1}", [
                        date(data.previous.day),
                        euro(data.previous.countedCash),
                      ])}
                    </small>
                  )}
                </span>
                <input
                  aria-label={t("Cash në fillim të ditës")}
                  required
                  inputMode="decimal"
                  pattern="[0-9]+([.][0-9]{1,2})?"
                  value={opening}
                  onChange={(e) => setOpening(moneyInput(e.target.value))}
                />
              </label>
              <div className="cash-line">
                <span>{t("+ Pagesat cash të ditës")}</span>
                <strong>{euro(data.cashTotal)}</strong>
              </div>
              <div className="cash-line total">
                <span>{t("Duhet të jenë në arkë")}</span>
                <strong>
                  {expected === null ? "—" : euro(centsMoney(expected))}
                </strong>
              </div>
              <label className="cash-line">
                <span>
                  {t("Cash i numëruar në fund")}
                  <small>{t("Paratë që numëruat vërtet në arkë.")}</small>
                </span>
                <input
                  aria-label={t("Cash i numëruar në fund")}
                  required
                  inputMode="decimal"
                  placeholder="0.00"
                  pattern="[0-9]+([.][0-9]{1,2})?"
                  value={counted}
                  onChange={(e) => setCounted(moneyInput(e.target.value))}
                />
              </label>
              {difference !== null && (
                <p
                  role="status"
                  className={`cash-result ${difference === 0n ? "ok" : "off"}`}
                >
                  {difference === 0n
                    ? t("Arka përputhet.")
                    : difference < 0n
                      ? t("Mungojnë {0} €. Shkruani arsyen më poshtë.", [
                          centsMoney(-difference),
                        ])
                      : t("{0} € më shumë. Shkruani arsyen më poshtë.", [
                          centsMoney(difference),
                        ])}
                </p>
              )}
              <label>
                {t("Shënime / Arsyeja e diferencës")}
                {!reasonNeeded && ` (${t("jo e detyrueshme")})`}
                <textarea
                  aria-label={t("Shënime / Arsyeja e diferencës")}
                  rows={2}
                  maxLength={2000}
                  placeholder={
                    closed
                      ? t("Pse po korrigjohet mbyllja?")
                      : t("p.sh. shpenzim ose tërheqje nga arka")
                  }
                  required={reasonNeeded}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </label>
              <button
                className="primary"
                disabled={
                  expected === null ||
                  difference === null ||
                  day > calendarDay()
                }
              >
                {busy
                  ? t("Duke ruajtur…")
                  : closed
                    ? t("Ruaj korrigjimin e mbylljes")
                    : t("Konfirmo mbylljen e arkës")}
              </button>
            </fieldset>
          </form>
          {closed && (
            <section className="card cash-history">
              <h2>{t("Historiku i mbylljeve")}</h2>
              {data.history.map((row) => (
                <div className="task-row" key={row.id}>
                  <div>
                    <strong>
                      {t("Mbyllja {0}", [row.revision])} · {row.user.name}
                    </strong>
                    <small>
                      {dateTime(row.createdAt)} ·{" "}
                      {t("{0} pagesa", [row.paymentCount])}
                    </small>
                    <p>
                      {t("Duhej: {0} · U numëruan: {1} · Diferenca: {2}", [
                        euro(row.expectedCash),
                        euro(row.countedCash),
                        euro(row.difference),
                      ])}
                    </p>
                    {row.notes && <p className="task-notes">{row.notes}</p>}
                  </div>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </>
  );
}
