// Dy nivelet e shkollës; ID-të i vendos migrimi "two_levels".
const YOUNG = "b0000000-0000-4000-8000-000000000007";
const OLDER = "b0000000-0000-4000-8000-000000000015";
const collator = new Intl.Collator("sq", { numeric: true });
export const sortLevels = (rows) =>
  [...rows].sort((a, b) => collator.compare(a.name, b.name));
// Niveli sipas moshës: deri 14 vjeç i pari, pastaj i dyti.
export function levelForBirthDate(rows, birthDate, today) {
  if (!birthDate) return undefined;
  const fifteen = `${Number(birthDate.slice(0, 4)) + 15}${birthDate.slice(4)}`;
  return rows.find((row) => row.id === (today < fifteen ? YOUNG : OLDER));
}
// Te nivelet kursi dhe grupi kanë emër të njëjtë; te historiku i vjetër jo.
export const programLabel = (course, group) =>
  !group || group === course ? course : `${course} · ${group}`;
