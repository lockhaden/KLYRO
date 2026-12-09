-- CreateEnum
CREATE TYPE "riot_verification_method" AS ENUM ('ICON', 'ADMIN', 'RSO');

-- AlterTable
ALTER TABLE "riot_accounts" ADD COLUMN     "check_expires_at" TIMESTAMP(3),
ADD COLUMN     "check_icon_id" INTEGER,
ADD COLUMN     "check_puuid" TEXT,
ADD COLUMN     "verification_method" "riot_verification_method";

