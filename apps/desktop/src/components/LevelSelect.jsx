import { useEffect, useRef, useState } from "react";
import { t, tm } from "../services/i18n.js";
import { api } from "../services/api";
import { calendarDay } from "../services/format";
import { levelForBirthDate, sortLevels } from "../services/levels";

// Zgjedhja e nivelit. Me `birthDate` niveli propozohet vetë sipas moshës.
export default function LevelSelect({
  value,
  onChange,
  emptyLabel,
  birthDate,
  required = false,
  label = t("Niveli"),
}) {
  const [rows, setRows] = useState([]),
    [error, setError] = useState("");
  const suggest = useRef(null);
  suggest.current = (levels) => {
    const level = !value && levelForBirthDate(levels, birthDate, calendarDay());
    if (level) onChange(level.id, level);
  };
  useEffect(() => {
    const controller = new AbortController();
    api("/groups?status=ACTIVE&limit=50", { signal: controller.signal })
      .then((result) => {
        const levels = sortLevels(result.items);
        setRows(levels);
        suggest.current(levels);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, []);
  return (
    <label>
      {label}
      <select
        aria-label={label}
        required={required}
        value={value}
        onChange={(e) =>
          onChange(
            e.target.value,
            rows.find((row) => row.id === e.target.value),
          )
        }
      >
        <option value="">{emptyLabel ?? t("Zgjidhni…")}</option>
        {rows.map((row) => (
          <option key={row.id} value={row.id}>
            {row.name}
          </option>
        ))}
      </select>
      {error && <small className="field-error">{tm(error)}</small>}
    </label>
  );
}
