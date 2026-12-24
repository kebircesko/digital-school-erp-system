import { useState } from "react";
import { ChevronRight } from "lucide-react";

// Lista e gjatë ndahet në vite: hapet viti i fundit, të tjerët me një klik.
// `rows` vijnë të renditura nga më të rejat; `summary` jep përmbledhjen e vitit.
export default function YearList({ rows, yearOf, summary, children }) {
  const years = [...new Set(rows.map(yearOf))].sort().reverse();
  const [toggled, setToggled] = useState({});
  return years.map((year, index) => {
    const items = rows.filter((row) => yearOf(row) === year);
    const open = toggled[year] ?? index === 0;
    return (
      <section className="year-group" key={year}>
        <button
          type="button"
          className="year-toggle"
          aria-expanded={open}
          onClick={() => setToggled({ ...toggled, [year]: !open })}
        >
          <ChevronRight size={16} aria-hidden="true" />
          <strong>{year}</strong>
          <span>{summary(items)}</span>
        </button>
        {open && items.map(children)}
      </section>
    );
  });
}
