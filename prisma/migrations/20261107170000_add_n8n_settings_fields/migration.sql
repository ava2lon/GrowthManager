-- AlterTable
ALTER TABLE "Integration" ADD COLUMN "syncEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Integration" ADD COLUMN "syncIntervalMinutes" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "Integration" ADD COLUMN "retentionDays" INTEGER NOT NULL DEFAULT 30;
