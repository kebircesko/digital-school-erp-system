import { t } from "../services/i18n.js";
export default function SortSelect({
  label,
  sort,
  columns,
  options = [],
  onChange,
}) {
  const value = `${sort.key}:${sort.direction}`;
  const column =
    !options.some(([key]) => key === value) &&
    columns.find(([key]) => key === sort.key)?.[1];
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {t(text)}
        </option>
      ))}
      <option value="createdAt:desc">{t("Më të rejat")}</option>
      <option value="createdAt:asc">{t("Më të vjetrat")}</option>
      {column && (
        <option value={value}>
          {t(column)} {sort.direction === "asc" ? "↑" : "↓"}
        </option>
      )}
    </select>
  );
}
