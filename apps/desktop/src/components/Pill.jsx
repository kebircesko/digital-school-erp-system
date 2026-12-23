import { t } from "../services/i18n.js";
import { calendarDay, euro, monthLabel } from "../services/format";
// Etiketë e vogël me ngjyrë për statuse (aktiv, joaktiv, i bllokuar, role…).
export default function Pill({ tone = "neutral", children }) {
  return (
    <span className={`badge pill-${tone}`}>
      <i />
      {children}
    </span>
  );
}

export const pill = (label, tone) => <Pill tone={tone}>{label}</Pill>;

// Shirit i vogël kapaciteti: 7 / 10.
export function capacity(used, total) {
  const ratio = total ? Math.min(1, used / total) : 0;
  const tone = ratio >= 1 ? "danger" : ratio >= 0.8 ? "warning" : "success";
  return (
    <span className="capacity" title={`${used} / ${total}`}>
      <span className="capacity-bar">
        <span
          className={`capacity-fill pill-${tone}`}
          style={{ width: `${Math.round(ratio * 100)}%` }}
        />
      </span>
      <small>
        {used} / {total}
      </small>
    </span>
  );
}

// Çmimi që paguhet vërtet; zbritja shkruhet poshtë vetëm kur ka.
// Teksti i zbritjes: "15.00 € zbritje deri Shkurt 2027", ose që ka mbaruar.
export function discountText({ discount, discountUntil }) {
  if (!(Number(discount) > 0)) return "";
  if (!discountUntil) return t("{0} zbritje", [euro(discount)]);
  return t(
    discountUntil < calendarDay().slice(0, 7)
      ? "Zbritja {0} mbaroi në {1}"
      : "{0} zbritje deri në {1}",
    [euro(discount), monthLabel(discountUntil)],
  );
}
export function enrollmentPrice(row) {
  const { monthlyPrice, discount, discountUntil } = row;
  const expired = discountUntil && discountUntil < calendarDay().slice(0, 7);
  const text = discountText(row);
  return (
    <div>
      <strong className="money">
        {euro(Number(monthlyPrice) - (expired ? 0 : Number(discount)))}
      </strong>
      {text && <small>{text}</small>}
    </div>
  );
}

export const twoLines = (first, second) => (
  <div>
    {first}
    <small>{second}</small>
  </div>
);
