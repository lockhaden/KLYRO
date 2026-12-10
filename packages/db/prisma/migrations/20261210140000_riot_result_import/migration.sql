-- AlterTable
ALTER TABLE "tournament_registrations" ADD COLUMN     "riot_puuid" TEXT;

-- AlterTable
ALTER TABLE "lobby_game_results" ADD COLUMN     "riot_match_id" TEXT;

-- CreateTable
CREATE TABLE "riot_tft_matches" (
    "match_id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "played_at" TIMESTAMP(3) NOT NULL,
    "payload" JSONB NOT NULL,
    "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "riot_tft_matches_pkey" PRIMARY KEY ("match_id")
);

