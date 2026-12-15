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
