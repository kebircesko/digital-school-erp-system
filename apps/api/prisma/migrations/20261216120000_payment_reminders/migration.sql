-- Kujtesat automatike të pagesave
ALTER TABLE "Invoice" ADD COLUMN "remindedUpcomingAt" TIMESTAMP(3);
ALTER TABLE "Invoice" ADD COLUMN "overdueReminders" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Invoice" ADD COLUMN "lastReminderAt" TIMESTAMP(3);

CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedById" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);
