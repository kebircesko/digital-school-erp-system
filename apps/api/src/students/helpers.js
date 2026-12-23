const { ConflictException } = require("@nestjs/common");
const { calendarDate, today } = require("../common/finance");

// Largimi sot vlen menjëherë; përfundimi në të ardhmen vlen vetëm pas asaj date.
function activeEnrollment(day = today()) {
  const date = calendarDate(day);
  return {
    startDate: { lte: date },
    OR: [
      { status: "ACTIVE", endDate: null },
      { status: "ACTIVE", endDate: { gte: date } },
      { status: "ENDED", endDate: { gt: date } },
    ],
  };
}
function incompletePhone(phone) {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length < 8 || digits.length > 15 || /^(\d)\1+$/.test(digits);
}
async function studentFilters(db, query) {
  const active = activeEnrollment();
  const filters = [];
  if (query.filter === "recent") {
    const to = new Date();
    filters.push({
      createdAt: { gte: new Date(to.getTime() - 30 * 86400000), lte: to },
    });
  }
  if (query.courseId || query.groupId)
    filters.push({
      enrollments: {
        some: {
          ...active,
          ...(query.courseId ? { courseId: query.courseId } : {}),
          ...(query.groupId ? { groupId: query.groupId } : {}),
        },
      },
    });
  if (query.filter === "noGroup")
    filters.push({ enrollments: { none: active } });
  if (query.filter === "debt")
    filters.push({
      invoices: { some: { status: { in: ["UNPAID", "PARTIAL"] } } },
    });
  if (query.filter === "endingSoon") {
    const from = calendarDate(today()),
      to = new Date(from.getTime() + 30 * 86400000);
    filters.push({
      enrollments: { some: { ...active, endDate: { gte: from, lte: to } } },
    });
  }
  if (query.filter === "incompletePhone") {
    const rows = await db.student.findMany({
      select: { id: true, parentPhone: true },
    });
    filters.push({
      id: {
        in: rows.filter((s) => incompletePhone(s.parentPhone)).map((s) => s.id),
      },
    });
  }
  return filters;
}
const plainName = (value) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
// Numri i gabimeve të shtypjes (shtim, heqje, ndërrim ose këmbim shkronjash).
function typos(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}
// "Ard" ~ "Ardi", "Ard" ~ "Ard Luan", "Duraj" ~ "Durja"; "Ana" dhe "Era" jo.
function closeName(a, b) {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 3) return false;
  const extra = long.length - short.length;
  if (long.startsWith(short) && (extra <= 2 || long[short.length] === " "))
    return true;
  const allowed = short.length >= 8 ? 2 : short.length >= 4 ? 1 : 0;
  return extra <= allowed && typos(short, long) <= allowed;
}
const nameKey = (row) => ({
  first: plainName(row.firstName),
  last: plainName(row.lastName),
});
const similarNames = (a, b) =>
  (closeName(a.last, b.last) && closeName(a.first, b.first)) ||
  (a.first === b.last && a.last === b.first);
/**
 * match: "exact" (emri dhe datëlindja), "similar" (emër i ngjashëm) ose,
 * me `related`, "surname" (vetëm mbiemri i njëjtë; informues, nuk e ndal ruajtjen).
 */
async function duplicates(db, dto, excludeId, related = false) {
  const person = nameKey(dto);
  const birthDate = dto.birthDate
    ? calendarDate(dto.birthDate).getTime()
    : null;
  const students = await db.student.findMany({
    where: {
      ...(dto.requestId
        ? {
            OR: [
              { registrationKey: null },
              { registrationKey: { not: dto.requestId } },
            ],
          }
        : {}),
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      birthDate: true,
      parentName: true,
      parentPhone: true,
      status: true,
    },
    orderBy: { createdAt: "asc" },
  });
  const found = { exact: [], similar: [], surname: [] };
  for (const row of students) {
    const other = nameKey(row);
    const same = other.first === person.first && other.last === person.last;
    if (same && row.birthDate.getTime() === birthDate)
      found.exact.push({ ...row, match: "exact" });
    else if (excludeId) continue;
    else if (similarNames(person, other))
      found.similar.push({ ...row, match: "similar" });
    else if (related && other.last === person.last)
      found.surname.push({ ...row, match: "surname" });
  }
  return [...found.exact, ...found.similar, ...found.surname].slice(0, 10);
}
// Çifte ekzistuese: emër i ngjashëm dhe e njëjta datëlindje ose i njëjti telefon.
function possibleDuplicates(students) {
  const rows = students.map((student) => ({
    student,
    key: nameKey(student),
    birth: student.birthDate.getTime(),
    phone: incompletePhone(student.parentPhone)
      ? ""
      : student.parentPhone.replace(/\D/g, "").slice(-8),
  }));
  const pairs = [];
  rows.forEach((a, index) => {
    for (const b of rows.slice(index + 1))
      if (
        (a.birth === b.birth || (a.phone && a.phone === b.phone)) &&
        similarNames(a.key, b.key)
      )
        pairs.push({
          id: `${a.student.id}:${b.student.id}`,
          students: [a.student, b.student],
        });
  });
  return pairs;
}
async function checkDuplicate(tx, dto, excludeId) {
  // Serialize writes to make the warning reliable even for concurrent submissions.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(612041)`;
  if (dto.allowDuplicate === true) return;
  const matches = await duplicates(tx, dto, excludeId);
  if (matches.length)
    throw new ConflictException({
      message:
        matches[0].match === "exact"
          ? "Ekziston nxënës me të njëjtin emër dhe datëlindje."
          : "Ekziston nxënës me emër të ngjashëm. Kontrolloni para se ta ruani.",
      duplicates: matches,
    });
}
// Çdo fjalë kërkohet veç e veç, që "Emri Mbiemri" ta gjejë nxënësin.
function studentNameSearch(search) {
  return {
    AND: search
      .trim()
      .split(/\s+/)
      .map((term) => ({
        OR: ["firstName", "lastName"].map((key) => ({
          [key]: { contains: term, mode: "insensitive" },
        })),
      })),
  };
}
module.exports = {
  studentNameSearch,
  activeEnrollment,
  incompletePhone,
  studentFilters,
  duplicates,
  possibleDuplicates,
  checkDuplicate,
};
