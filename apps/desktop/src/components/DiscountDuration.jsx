import { t } from "../services/i18n.js";
import { calendarDay, euro, monthLabel } from "../services/format";

const shift = (period, months) => {
  const [year, month] = period.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1))
    .toISOString()
    .slice(0, 7);
};
export const discountEnd = (startDate, months) =>
  shift(startDate.slice(0, 7), Number(months) - 1);

// Zbritja e re fillon nga ky muaj, ose nga muaji pas faturës së fundit.
export const nextBillable = (startDate, lastInvoiced) =>
  [
    calendarDay().slice(0, 7),
    startDate.slice(0, 7),
    lastInvoiced ? shift(lastInvoiced, 1) : "",
  ]
    .sort()
    .at(-1);
export const monthsBetween = (from, until) => {
  const [a, b] = [from, until].map((period) => {
    const [year, month] = period.split("-").map(Number);
    return year * 12 + month;
  });
  return b - a + 1;
};
// Sa muaj vlen zbritja; pas tyre faturat dalin me çmimin e plotë.
export default function DiscountDuration({
  value,
  onChange,
  startDate,
  monthlyPrice,
  discount,
}) {
  if (!(Number(discount) > 0)) return null;
  const until = value && startDate ? discountEnd(startDate, value) : null;
  const reduced = euro(Number(monthlyPrice) - Number(discount));
  return (
    <label className="full discount-duration">
      {t("Zbritja vlen për")}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("Gjithë kohën")}</option>
        {Array.from(
          { length: Math.max(12, Number(value)) },
          (_, i) => i + 1,
        ).map((months) => (
          <option key={months} value={months}>
            {months === 1 ? t("1 muaj") : t("{0} muaj", [months])}
          </option>
        ))}
      </select>
      <small>
        {until
          ? t("{0} deri në fund të {1}, pastaj {2} në muaj.", [
              reduced,
              monthLabel(until),
              euro(monthlyPrice),
            ])
          : t("{0} çdo muaj, pa afat.", [reduced])}
      </small>
    </label>
  );
}
