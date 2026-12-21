import { z } from "zod";

/**
 * Centralised server environment validation (F-10).
 *
 * Required variables fail fast with the variable names listed. Optional
 * integration variables (Meta, Ayrshare, AI, Sentry) only enable their
 * feature when present — `isMetaConfigured()` is the gate for direct
 * Meta publishing.
 *
 * During `next build` page-collection (NEXT_PHASE=phase-production-build)
 * validation is skipped so CI can compile without secrets; at real
 * runtime a missing required variable throws immediately.
 */

const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";

const KNOWN_DEV_DEFAULTS = [
  "omnibrand_kms_key_v1_secure_2026",
  "omnibrand_kms_key_v2_rotated_2026",
  "omnibrand_super_secure_auth_session_secret_2026_change_in_prod",
  "omnibrand_webhook_shared_secret_2026",
];

const ServerEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  // Required always (runtime)
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(16),
  KMS_MASTER_KEY_V1: z.string().min(8),
  KMS_MASTER_KEY_V2: z.string().min(8),

  // Optional tuning
  NEXT_PUBLIC_APP_URL: z.string().url().optional().default("http://localhost:3000"),
  REDIS_URL: z.string().optional(),
  DIRECT_URL: z.string().optional(),
  WEBHOOK_SHARED_SECRET: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  LOG_LEVEL: z.string().optional().default("info"),

  // Direct Meta Graph API (optional — enables FB/IG publishing when set)
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_GRAPH_VERSION: z.string().optional().default("v21.0"),
  META_REDIRECT_URI: z.string().url().optional(),
  META_WEBHOOK_VERIFY_TOKEN: z.string().optional(),

  // Ayrshare fallback publisher (optional)
  AYRSHARE_API_KEY: z.string().optional(),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached) return cached;

  if (isBuildPhase) {
    // Build-time only: return parsed-with-defaults shallow copy so module
    // import never throws during page collection. Real calls happen at runtime.
    cached = ServerEnvSchema.parse({
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || "https://build-placeholder.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "build-placeholder-anon-key-000000",
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || "build-placeholder-service-key-000",
      DATABASE_URL: process.env.DATABASE_URL || "postgresql://build:build@localhost:5432/build",
      AUTH_SECRET: process.env.AUTH_SECRET || "build-placeholder-auth-secret",
      KMS_MASTER_KEY_V1: process.env.KMS_MASTER_KEY_V1 || "build-placeholder-kms-v1",
      KMS_MASTER_KEY_V2: process.env.KMS_MASTER_KEY_V2 || "build-placeholder-kms-v2",
    });
    return cached;
  }

  const parsed = ServerEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(
      `[OmniBrand] Invalid server environment — fix your .env (see .env.example):\n - ${missing.join("\n - ")}`
    );
  }

  // Production must never run on the shipped dev-default secrets.
  if (parsed.data.NODE_ENV === "production") {
    const bad = KNOWN_DEV_DEFAULTS.filter(
      (d) =>
        parsed.data.AUTH_SECRET === d ||
        parsed.data.KMS_MASTER_KEY_V1 === d ||
        parsed.data.KMS_MASTER_KEY_V2 === d
    );
    if (bad.length > 0) {
      throw new Error(
        "[OmniBrand] Refusing to start in production with known dev-default secrets. Set strong AUTH_SECRET and KMS_MASTER_KEY_V1/V2."
      );
    }
  }

  cached = parsed.data;
  return cached;
}

export function isLinkedinConfigured(): boolean {
  return Boolean(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET);
}

export function getLinkedinConfig() {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return {
    clientId: process.env.LINKEDIN_CLIENT_ID || "",
    clientSecret: process.env.LINKEDIN_CLIENT_SECRET || "",
    redirectUri: process.env.LINKEDIN_REDIRECT_URI || `${appUrl}/api/linkedin/callback`,
    appUrl,
  };
}

export function isMetaConfigured(): boolean {
  const appId = process.env.META_APP_ID;
  const appSecret = process.env.META_APP_SECRET;
  return Boolean(appId && appSecret);
}

export function getMetaConfig() {
  // Reads META_* directly (no full server-env validation) so webhook
  // verification and the standalone worker don't require Supabase env.
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return {
    appId: process.env.META_APP_ID || "",
    appSecret: process.env.META_APP_SECRET || "",
    graphVersion: process.env.META_GRAPH_VERSION || "v21.0",
    redirectUri: process.env.META_REDIRECT_URI || `${appUrl}/api/meta/callback`,
    webhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN || "",
    appUrl,
  };
}
