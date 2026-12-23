import { t, tm } from "../services/i18n.js";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
// Pjesët e përbashkëta të listave të faturave dhe pagesave.
export function Messages({ error, notice, clearError, clearNotice }) {
  return (
    <>
      {error && (
        <div className="error dismissible" role="alert">
          <span>{tm(error)}</span>
          <button aria-label={t("Mbyll mesazhin")} onClick={clearError}>
            ×
          </button>
        </div>
      )}
      {notice && (
        <div className="success dismissible" role="status">
          <span>{tm(notice)}</span>
          <button aria-label={t("Mbyll mesazhin")} onClick={clearNotice}>
            ×
          </button>
        </div>
      )}
    </>
  );
}
export function Totals({ label, items }) {
  return (
    <section className="list-totals" aria-label={label}>
      {items.map(([name, value, tone]) => (
        <div key={name}>
          <span>{name}</span>
          <strong className={tone}>{value}</strong>
        </div>
      ))}
    </section>
  );
}
export function FilterTabs({ label, value, options, onChange }) {
  return (
    <div className="billing-filter-tabs" role="group" aria-label={label}>
      {options.map(([id, name, count]) => (
        <button
          key={id}
          type="button"
          className="secondary"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
        >
          {name}
          {count === undefined ? "" : ` (${count})`}
        </button>
      ))}
    </div>
  );
}
export function MonthFilter({ label, value, onChange }) {
  return (
    <span className="month-filter">
      <input
        aria-label={label}
        type="month"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button
          type="button"
          className="secondary"
          aria-label={t("Të gjithë muajt")}
          title={t("Të gjithë muajt")}
          onClick={() => onChange("")}
        >
          <X size={14} />
        </button>
      )}
    </span>
  );
}
export function Pager({ data, page, setPage }) {
  if (!data || data.pages <= 1) return null;
  return (
    <div className="pagination">
      <span>
        {t("{0} regjistrime · Faqja {1} / {2}", [data.total, page, data.pages])}
      </span>
      <div>
        <button
          aria-label={t("Faqja paraprake")}
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <button
          aria-label={t("Faqja tjetër")}
          disabled={page >= data.pages}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
