const { today, calendarDate, periodDates } = require("./finance");
const { pagination } = require("./query");
const { BadRequestException } = require("@nestjs/common");

function invoiceGaps(enrollments, invoices, day = today()) {
  const current = day.slice(0, 7);
  const registered = new Set(
    invoices
      .filter((row) => row.status !== "VOID")
      .map((row) => `${row.courseId}:${row.period}`),
  );
  const courses = new Map();
  for (const enrollment of enrollments) {
    const start = new Date(enrollment.startDate).toISOString().slice(0, 10);
    if (start > day) continue;
    const end = enrollment.endDate
      ? new Date(enrollment.endDate).toISOString().slice(0, 7)
      : current;
    const last = end < current ? end : current;
    const first = start.slice(0, 7);
    if (!courses.has(enrollment.courseId))
      courses.set(enrollment.courseId, {
        courseId: enrollment.courseId,
        courseName: enrollment.course.name,
        periods: new Set(),
      });
    const course = courses.get(enrollment.courseId);
    let [year, month] = first.split("-").map(Number);
    for (
      let period = first;
      period <= last;
      period = `${year}-${String(month).padStart(2, "0")}`
    ) {
      if (!registered.has(`${enrollment.courseId}:${period}`))
        course.periods.add(period);
      if (++month > 12) {
        month = 1;
        year++;
      }
    }
  }
  const items = [];
  for (const course of courses.values()) {
    const periods = [...course.periods].sort();
    if (!periods.length) continue;
    const ranges = [];
    for (const period of periods) {
      const previous = ranges.at(-1);
      const [year, month] = period.split("-").map(Number);
      const prior = `${month === 1 ? year - 1 : year}-${String(month === 1 ? 12 : month - 1).padStart(2, "0")}`;
      if (previous?.to === prior) {
        previous.to = period;
        previous.count++;
      } else ranges.push({ from: period, to: period, count: 1 });
    }
    items.push({
      courseId: course.courseId,
      courseName: course.courseName,
      total: periods.length,
      ranges,
    });
  }
  return {
    total: items.reduce((sum, course) => sum + course.total, 0),
    courses: items,
  };
}

async function missingInvoiceList(db, query) {
  if (query.period) periodDates(query.period);
  const sort = query.sort ?? "createdAt:desc";
  if (!/^(createdAt|studentName|courseName|period):(asc|desc)$/.test(sort))
    throw new BadRequestException("Renditja është e pavlefshme.");
  const day = today();
  const students = await db.student.findMany({
    where: {
      status: "ACTIVE",
      ...(query.studentId ? { id: query.studentId } : {}),
      ...(query.search?.trim()
        ? {
            AND: query.search
              .trim()
              .split(/\s+/)
              .map((term) => ({
                OR: ["firstName", "lastName"].map((key) => ({
                  [key]: { contains: term, mode: "insensitive" },
                })),
              })),
          }
        : {}),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      createdAt: true,
      updatedAt: true,
      enrollments: {
        select: {
          id: true,
          createdAt: true,
          courseId: true,
          groupId: true,
          startDate: true,
          endDate: true,
          course: { select: { name: true } },
          group: { select: { name: true } },
          invoicePrices: { select: { id: true, updatedAt: true } },
        },
        orderBy: [{ startDate: "asc" }, { id: "asc" }],
      },
      invoices: {
        select: {
          id: true,
          courseId: true,
          period: true,
          status: true,
          createdAt: true,
        },
      },
      payments: { select: { id: true, createdAt: true, reversedAt: true } },
      attendance: { select: { id: true, updatedAt: true } },
      tasks: { select: { id: true, createdAt: true, completedAt: true } },
    },
  });
  const activity = new Map();
  const owners = new Map();
  for (const student of students) {
    const records = [
      student,
      ...student.enrollments,
      ...student.enrollments.flatMap(
        (enrollment) => enrollment.invoicePrices ?? [],
      ),
      ...student.invoices,
      ...(student.payments ?? []),
      ...(student.attendance ?? []),
      ...(student.tasks ?? []),
    ];
    let latest = 0;
    for (const record of records) {
      if (record.id) owners.set(record.id, student.id);
      for (const field of [
        "createdAt",
        "updatedAt",
        "reversedAt",
        "completedAt",
      ])
        if (record[field])
          latest = Math.max(latest, new Date(record[field]).getTime());
    }
    activity.set(student.id, latest);
  }
  if (owners.size) {
    const audits = await db.auditLog.groupBy({
      by: ["entityId"],
      where: { entityId: { in: [...owners.keys()] } },
      _max: { createdAt: true },
    });
    for (const audit of audits) {
      const studentId = owners.get(audit.entityId);
      activity.set(
        studentId,
        Math.max(
          activity.get(studentId),
          new Date(audit._max.createdAt).getTime(),
        ),
      );
    }
  }
  const rows = [];
  for (const student of students) {
    const enrollments = student.enrollments.filter(
      (enrollment) =>
        (!query.courseId || enrollment.courseId === query.courseId) &&
        (!query.groupId || enrollment.groupId === query.groupId),
    );
    const gaps = invoiceGaps(enrollments, student.invoices, day);
    for (const course of gaps.courses) {
      for (const range of course.ranges) {
        const date = calendarDate(`${range.from}-01`);
        for (
          let period = range.from;
          period <= range.to;
          date.setUTCMonth(date.getUTCMonth() + 1),
            period = date.toISOString().slice(0, 7)
        ) {
          if (query.period && period !== query.period) continue;
          if (query.periodFrom && period < query.periodFrom) continue;
          if (query.periodTo && period > query.periodTo) continue;
          const { first, last } = periodDates(period);
          const enrollment = enrollments.find(
            (e) =>
              e.courseId === course.courseId &&
              e.startDate <= last &&
              (!e.endDate || e.endDate >= first),
          );
          rows.push({
            id: `${student.id}:${course.courseId}:${period}`,
            studentId: student.id,
            studentName: `${student.firstName} ${student.lastName}`,
            student: {
              id: student.id,
              firstName: student.firstName,
              lastName: student.lastName,
            },
            courseId: course.courseId,
            courseName: course.courseName,
            groupName: enrollment?.group.name ?? "",
            period,
            status: "MISSING",
          });
        }
      }
    }
  }
  const [key, direction] = sort.split(":");
  rows.sort(
    (a, b) =>
      (key === "createdAt"
        ? activity.get(a.studentId) - activity.get(b.studentId)
        : String(a[key]).localeCompare(String(b[key]), "sq", {
            numeric: true,
          })) * (direction === "asc" ? 1 : -1) ||
      (key === "createdAt" ? b.period.localeCompare(a.period) : 0) ||
      a.id.localeCompare(b.id),
  );
  return {
    ...pagination(
      rows.length,
      query,
      rows.slice((query.page - 1) * query.limit, query.page * query.limit),
    ),
    missing: true,
  };
}

// Muajt pa faturë të disa nxënësve: numri dhe muaji më i vjetër.
async function missingByStudent(db, studentIds) {
  if (!studentIds.length) return new Map();
  const students = await db.student.findMany({
    where: { id: { in: studentIds }, status: "ACTIVE" },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      enrollments: {
        select: {
          courseId: true,
          startDate: true,
          endDate: true,
          course: { select: { name: true } },
        },
      },
      invoices: { select: { courseId: true, period: true, status: true } },
    },
  });
  const result = new Map();
  for (const { enrollments, invoices, ...student } of students) {
    const gaps = invoiceGaps(enrollments, invoices);
    if (!gaps.total) continue;
    const [first] = gaps.courses
      .map((course) => ({
        courseId: course.courseId,
        period: course.ranges[0].from,
      }))
      .sort((a, b) => a.period.localeCompare(b.period));
    result.set(student.id, { total: gaps.total, student, ...first });
  }
  return result;
}

module.exports = { invoiceGaps, missingInvoiceList, missingByStudent };
