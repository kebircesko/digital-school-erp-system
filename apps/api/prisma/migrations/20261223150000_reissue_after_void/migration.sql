-- Një faturë e vlefshme për nxënës, kurs dhe muaj; e anuluara nuk e bllokon muajin.
DROP INDEX "Invoice_studentId_courseId_period_key";
CREATE UNIQUE INDEX "Invoice_active_month_key" ON "Invoice"("studentId", "courseId", "period") WHERE "status" <> 'VOID';
CREATE INDEX "Invoice_studentId_courseId_period_idx" ON "Invoice"("studentId", "courseId", "period");
