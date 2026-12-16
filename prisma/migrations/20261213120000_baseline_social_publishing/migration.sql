-- OmniBrand OS baseline migration (hand-authored from prisma/schema.prisma
-- + supabase/schema.sql; verified against the Prisma datamodel).
-- Apply with: npx prisma migrate deploy
-- For a brand-new Docker Postgres, docker-compose also mounts
-- prisma/migrations-init/01-schema.sql into docker-entrypoint-initdb.d.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS "organizations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'ENTERPRISE',
    "ai_credits_limit" INTEGER NOT NULL DEFAULT 100000,
    "ai_credits_used" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "organizations_slug_key" ON "organizations"("slug");

CREATE TABLE IF NOT EXISTS "workspaces" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "profiles" (
    "id" UUID NOT NULL,
    "organization_id" UUID REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "avatar_url" TEXT,
    "role" TEXT NOT NULL DEFAULT 'OWNER',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "profiles_email_key" ON "profiles"("email");

CREATE TABLE IF NOT EXISTS "memberships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "workspace_id" UUID REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "role" TEXT NOT NULL DEFAULT 'OWNER',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "memberships_user_id_organization_id_workspace_id_key"
    ON "memberships"("user_id", "organization_id", "workspace_id");

CREATE TABLE IF NOT EXISTS "brands" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "tagline" TEXT,
    "description" TEXT,
    "industry" TEXT NOT NULL DEFAULT 'Technology',
    "website" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "brands_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "brand_kits" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "brand_id" UUID NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "primary_color" TEXT NOT NULL DEFAULT '#3B82F6',
    "secondary_color" TEXT NOT NULL DEFAULT '#0F172A',
    "accent_color" TEXT NOT NULL DEFAULT '#F43F5E',
    "font_heading" TEXT NOT NULL DEFAULT 'Plus Jakarta Sans',
    "font_body" TEXT NOT NULL DEFAULT 'Plus Jakarta Sans',
    "tone_keywords" TEXT[] NOT NULL DEFAULT ARRAY['Modern', 'Professional', 'Visionary'],
    "tone_directives" TEXT NOT NULL DEFAULT 'Speak with bold clarity and strategic precision.',
    "target_audience" TEXT NOT NULL DEFAULT 'Modern digital enterprises and consumers.',
    "do_not_say" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "must_include" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "brand_kits_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "brand_kits_brand_id_key" ON "brand_kits"("brand_id");

CREATE TABLE IF NOT EXISTS "campaigns" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "brand_id" UUID NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "name" TEXT NOT NULL,
    "objective" TEXT NOT NULL DEFAULT 'AWARENESS',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "budget" DECIMAL(12, 2) NOT NULL DEFAULT 5000.00,
    "spend" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    "start_date" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "end_date" TIMESTAMPTZ(6),
    "channels" TEXT[] NOT NULL DEFAULT ARRAY['INSTAGRAM', 'LINKEDIN'],
    "caption" TEXT,
    "hashtags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "media_url" TEXT,
    "scheduled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "contacts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "brand_id" UUID REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "company" TEXT,
    "lifecycle_stage" TEXT NOT NULL DEFAULT 'LEAD',
    "consent_status" TEXT NOT NULL DEFAULT 'OPTED_IN',
    "lead_score" INTEGER NOT NULL DEFAULT 50,
    "attributed_revenue" DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    "source" TEXT NOT NULL DEFAULT 'Website Enquiry',
    "last_interaction_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "journeys" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "brand_id" UUID REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "trigger_type" TEXT NOT NULL DEFAULT 'FORM_SUBMISSION',
    "canvas_nodes" JSONB NOT NULL DEFAULT '[]',
    "canvas_edges" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "journeys_pkey" PRIMARY KEY ("id")
);

-- === Added 2026-12-13: Direct Meta publishing =============================

CREATE TABLE IF NOT EXISTS "social_accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "provider" TEXT NOT NULL DEFAULT 'META',
    "platform" TEXT NOT NULL,
    "external_account_id" TEXT NOT NULL,
    "page_id" TEXT,
    "page_name" TEXT,
    "username" TEXT,
    "access_token_encrypted" TEXT NOT NULL,
    "token_expires_at" TIMESTAMPTZ(6),
    "scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'CONNECTED',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "social_accounts_workspace_provider_platform_external_key"
    ON "social_accounts"("workspace_id", "provider", "platform", "external_account_id");

CREATE TABLE IF NOT EXISTS "publish_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    "campaign_id" UUID REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
    "idempotency_key" TEXT,
    "overall_status" TEXT NOT NULL DEFAULT 'QUEUED',
    "channels" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "caption" TEXT,
    "media_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "channel_results" JSONB NOT NULL DEFAULT '[]',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "scheduled_at" TIMESTAMPTZ(6),
    "next_retry_at" TIMESTAMPTZ(6),
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT timezone('utc'::text, now()),
    CONSTRAINT "publish_jobs_pkey" PRIMARY KEY ("id")
);

-- Existing deployments created from supabase/schema.sql already have an
-- older publish_jobs WITHOUT these columns (CREATE TABLE above is then a
-- no-op). These ADD COLUMN guards MUST run before the indexes below.
ALTER TABLE "campaigns" ADD COLUMN IF NOT EXISTS "scheduled_at" TIMESTAMPTZ(6);
ALTER TABLE "publish_jobs" ADD COLUMN IF NOT EXISTS "campaign_id" UUID REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "publish_jobs" ADD COLUMN IF NOT EXISTS "scheduled_at" TIMESTAMPTZ(6);
ALTER TABLE "publish_jobs" ADD COLUMN IF NOT EXISTS "next_retry_at" TIMESTAMPTZ(6);

CREATE UNIQUE INDEX IF NOT EXISTS "publish_jobs_workspace_id_idempotency_key_key"
    ON "publish_jobs"("workspace_id", "idempotency_key");
-- Worker polling index: due QUEUED / retry-due FAILED rows.
CREATE INDEX IF NOT EXISTS "publish_jobs_due_idx"
    ON "publish_jobs"("overall_status", "scheduled_at", "next_retry_at");
