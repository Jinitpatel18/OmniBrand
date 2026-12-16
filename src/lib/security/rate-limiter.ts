import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_REGEX } from "@/lib/db/tenant-resolver";

interface RateLimitBucket {
  timestamps: number[];
}

const RATE_LIMIT_STORE = new Map<string, RateLimitBucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Sliding-window rate limiter per tenant/user/endpoint key.
 */
export function checkRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;
  const bucket = RATE_LIMIT_STORE.get(key) || { timestamps: [] };

  bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);

  if (bucket.timestamps.length >= maxRequests) {
    const oldest = bucket.timestamps[0] || now;
    RATE_LIMIT_STORE.set(key, bucket);
    return {
      allowed: false,
      remaining: 0,
      resetAt: oldest + windowMs,
    };
  }

  bucket.timestamps.push(now);
  RATE_LIMIT_STORE.set(key, bucket);

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - bucket.timestamps.length),
    resetAt: now + windowMs,
  };
}

/**
 * Meters AI credit consumption against the organization's quota in Supabase.
 */
export async function deductAiCredits(
  organizationId: string | undefined,
  credits: number
): Promise<{ ok: boolean; creditsUsed?: number; limit?: number }> {
  if (!organizationId || !UUID_REGEX.test(organizationId)) {
    return { ok: true };
  }

  try {
    const supabaseAdmin = createAdminClient();
    const { data: org } = await supabaseAdmin
      .from("organizations")
      .select("ai_credits_used, ai_credits_limit")
      .eq("id", organizationId)
      .maybeSingle();

    if (!org) {
      return { ok: true };
    }

    const currentUsed = Number(org.ai_credits_used || 0);
    const limit = Number(org.ai_credits_limit || 100000);
    const nextUsed = currentUsed + credits;

    if (nextUsed > limit) {
      return { ok: false, creditsUsed: currentUsed, limit };
    }

    await supabaseAdmin
      .from("organizations")
      .update({ ai_credits_used: nextUsed })
      .eq("id", organizationId);

    return { ok: true, creditsUsed: nextUsed, limit };
  } catch (err) {
    console.warn("[AI_CREDIT_METER_WARN]", err);
    return { ok: true };
  }
}
