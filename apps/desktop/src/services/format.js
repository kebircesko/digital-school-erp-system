import { t, getLocale } from "./i18n.js";
export function calendarDay(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Tirane",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export const date = (value) => {
  const date = new Date(value);
  return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`;
};
// Data dhe ora në formatin vendor DD.MM.YYYY HH:MM (pa varësi nga Intl i sistemit).
export const dateTime = (value) => {
  const d = new Date(value);
  return `${date(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
// Shumat gjithmonë me dy shifra dhjetore: 30 → "30.00 €".
export const euro = (value) =>
  value === null || value === undefined || value === ""
    ? "—"
    : `${Number(value).toFixed(2)} €`;
export function paymentDeadline(invoice, day = calendarDay()) {
  if (!["UNPAID", "PARTIAL"].includes(invoice.status)) return null;
  if (!invoice.dueDate) return null;
  const days = Math.round(
    (Date.parse(String(invoice.dueDate).slice(0, 10) + "T00:00:00Z") -
      Date.parse(day + "T00:00:00Z")) /
      86400000,
  );
  if (!Number.isFinite(days)) return null;
  return {
    days,
    tone: days < 0 ? "overdue" : days <= 7 ? "soon" : "later",
    label:
      days < 0
        ? t("Vonesë {0} ditë", [Math.abs(days)])
        : days === 0
          ? t("Afati sot")
          : days === 1
            ? t("Mbetet 1 ditë")
            : t("Mbeten {0} ditë", [days]),
  };
}
// Chrome/Electron nuk i ka emrat shqip të muajve, prandaj mbahen këtu.
const monthsSq = [
  "Janar",
  "Shkurt",
  "Mars",
  "Prill",
  "Maj",
  "Qershor",
  "Korrik",
  "Gusht",
  "Shtator",
  "Tetor",
  "Nëntor",
  "Dhjetor",
];
export function monthLabel(period) {
  const [year, month] = period.split("-");
  if (getLocale() === "sq-AL") return `${monthsSq[Number(month) - 1]} ${year}`;
  return new Intl.DateTimeFormat(getLocale(), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(period + "-01T12:00:00Z"));
}
