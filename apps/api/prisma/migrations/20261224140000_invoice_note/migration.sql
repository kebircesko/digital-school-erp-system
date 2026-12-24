-- Shënim opsional që del në faturën e printuar.
ALTER TABLE "Invoice" ADD COLUMN "note" TEXT NOT NULL DEFAULT '';
