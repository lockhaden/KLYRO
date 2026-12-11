-- Google sign-in
ALTER TYPE "auth_provider" ADD VALUE 'GOOGLE';

CREATE TABLE "pending_external_signups" (
    "id" UUID NOT NULL,
    "provider" "auth_provider" NOT NULL,
    "subject" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pending_external_signups_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pending_external_signups_token_hash_key" ON "pending_external_signups"("token_hash");
CREATE INDEX "pending_external_signups_expires_at_idx" ON "pending_external_signups"("expires_at");
