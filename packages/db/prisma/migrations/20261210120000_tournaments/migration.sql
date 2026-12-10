-- CreateEnum
CREATE TYPE "tournament_format" AS ENUM ('TOP4_CUT', 'POINTS');

-- CreateEnum
CREATE TYPE "tournament_status" AS ENUM ('DRAFT', 'REGISTRATION', 'CHECK_IN', 'LIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "result_source" AS ENUM ('MANUAL', 'RIOT_API');

-- CreateTable
CREATE TABLE "tournaments" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "game" TEXT NOT NULL DEFAULT 'tft',
    "format" "tournament_format" NOT NULL,
    "config" JSONB NOT NULL,
    "status" "tournament_status" NOT NULL DEFAULT 'DRAFT',
    "platform" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "max_players" INTEGER NOT NULL,
    "seed" INTEGER NOT NULL,
    "created_by_id" UUID,
    "published_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_registrations" (
    "id" UUID NOT NULL,
    "tournament_id" UUID NOT NULL,
    "user_id" UUID,
    "username" TEXT NOT NULL,
    "riot_game_name" TEXT NOT NULL,
    "riot_tag_line" TEXT NOT NULL,
    "riot_verified" BOOLEAN NOT NULL,
    "seed" INTEGER NOT NULL,
    "checked_in_at" TIMESTAMP(3),
    "playing" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournament_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_games" (
    "id" UUID NOT NULL,
    "tournament_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "stage" INTEGER NOT NULL,
    "game_in_stage" INTEGER NOT NULL,
    "is_final" BOOLEAN NOT NULL,
    "lobbies" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournament_games_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lobby_game_results" (
    "id" UUID NOT NULL,
    "game_id" UUID NOT NULL,
    "lobby_index" INTEGER NOT NULL,
    "placements" JSONB NOT NULL,
    "source" "result_source" NOT NULL DEFAULT 'MANUAL',
    "entered_by_id" UUID,
    "verified_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lobby_game_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log_entries" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "tournament_id" UUID,
    "action" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tournaments_status_starts_at_idx" ON "tournaments"("status", "starts_at");

-- CreateIndex
CREATE INDEX "tournament_registrations_user_id_idx" ON "tournament_registrations"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_registrations_tournament_id_user_id_key" ON "tournament_registrations"("tournament_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_games_tournament_id_sequence_key" ON "tournament_games"("tournament_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "lobby_game_results_game_id_lobby_index_key" ON "lobby_game_results"("game_id", "lobby_index");

-- CreateIndex
CREATE INDEX "audit_log_entries_tournament_id_created_at_idx" ON "audit_log_entries"("tournament_id", "created_at");

-- AddForeignKey
ALTER TABLE "tournaments" ADD CONSTRAINT "tournaments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_registrations" ADD CONSTRAINT "tournament_registrations_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_registrations" ADD CONSTRAINT "tournament_registrations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_games" ADD CONSTRAINT "tournament_games_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lobby_game_results" ADD CONSTRAINT "lobby_game_results_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "tournament_games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lobby_game_results" ADD CONSTRAINT "lobby_game_results_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log_entries" ADD CONSTRAINT "audit_log_entries_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log_entries" ADD CONSTRAINT "audit_log_entries_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

