const { periodDates } = require("./finance");
const { ConflictException } = require("@nestjs/common");

// One calendar month after the invoice's service month, anchored to enrollment day.
// Always reuse the original day so February never shifts March's anniversary.
function registrationDeadline(period, startDate) {
  const { first } = periodDates(period);
  first.setUTCMonth(first.getUTCMonth() + 1);
  const last = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  );
  const day = new Date(startDate).getUTCDate();
  if (!Number.isInteger(day))
    throw new Error("Data e regjistrimit është e pavlefshme.");
  first.setUTCDate(Math.min(day, last.getUTCDate()));
  return first.toISOString().slice(0, 10);
}

function checkOldestMonths(openInvoices, allocations) {
  const selected = new Map(
    allocations.map((row) => [row.invoiceId, row.amount]),
  );
  for (const target of openInvoices.filter((row) => selected.has(row.id))) {
    const older = openInvoices.find(
      (row) =>
        row.period < target.period &&
        (!selected.has(row.id) ||
          selected.get(row.id).lt(row.amount.minus(row.paidAmount))),
    );
    if (older)
      throw new ConflictException(
        `Mbyllni fillimisht muajin ${older.period} (${older.number}). Mbetja: ${older.amount.minus(older.paidAmount).toFixed(2)} EUR.`,
      );
  }
}
// Fatura e muajit sipas nxënësit dhe kursit; e vlefshmja ka përparësi ndaj së anuluarës.
function invoicesByMonth(invoices) {
  const map = new Map();
  for (const invoice of invoices) {
    const key = `${invoice.studentId}:${invoice.courseId}:${invoice.period}`;
    if (
      invoice.status !== "VOID" ||
      (map.get(key)?.status ?? "VOID") === "VOID"
    )
      map.set(key, invoice);
  }
  return map;
}
// Muaji i fundit me zbritje, duke numëruar edhe muajin e fillimit.
function discountEnd(startDate, months) {
  const { first } = periodDates(startDate.slice(0, 7));
  first.setUTCMonth(first.getUTCMonth() + months - 1);
  return first.toISOString().slice(0, 7);
}
// Muaji i parë që ende mund të marrë zbritje të re: ky muaj, ose pas faturës së fundit.
function nextBillable(startDate, lastPeriod, month) {
  const after = lastPeriod ? discountEnd(lastPeriod, 2) : "";
  return [month, startDate.toISOString().slice(0, 7), after].sort().at(-1);
}
// Zbritja që vlen për muajin e dhënë; pas `discountUntil` çmimi është i plotë.
function discountFor(enrollment, period) {
  const { discount, discountUntil } = enrollment;
  return discountUntil && period > discountUntil
    ? discount.minus(discount)
    : discount;
}
module.exports = {
  invoicesByMonth,
  registrationDeadline,
  checkOldestMonths,
  discountEnd,
  nextBillable,
  discountFor,
};
