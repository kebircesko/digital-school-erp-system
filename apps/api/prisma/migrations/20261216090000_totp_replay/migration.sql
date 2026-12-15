-- Mbrojtje nga ripërdorimi i kodit 2FA
ALTER TABLE "User" ADD COLUMN "totpLastStep" INTEGER;
