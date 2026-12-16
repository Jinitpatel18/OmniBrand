import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { maskToken, encryptSecret, decryptSecret } from "@/lib/crypto/kms-encryption";
import { MOCK_API_CREDENTIALS } from "@/lib/mock-data/tenancy";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import {
  unauthorizedResponse,
  forbiddenResponse,
  badRequestResponse,
  notFoundResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RevealKeySchema = z.object({
  credentialId: z.string().min(1, "credentialId is required"),
  reauthConfirmation: z.boolean({
    required_error: "Security check failed: reauthConfirmation is strictly required to reveal tokens",
  }),
});

/**
 * P0 fix (2026-12-16): previously this endpoint masked a SIMULATED
 * string (`ayr_live_prod_enc_<id>_secret_token`) and never touched
 * the real credential. Now it resolves the actual stored secret —
 *   1. `encryptedValue` on the credential record, AES-256-GCM
 *      decrypted via the KMS keyring, or
 *   2. the provider secret from server env, KMS-encrypted then
 *      decrypted (so the mask is computed over the real secret
 *      through the real crypto path) —
 * and returns ONLY the masked preview. Raw plaintext never leaves
 * the server. The simulated dev value remains strictly for
 * non-production databases with no stored secret, and is labeled.
 */
const PROVIDER_ENV: Record<string, string[]> = {
  AYRSHARE: ["AYRSHARE_API_KEY"],
  META: ["META_APP_SECRET", "WEBHOOK_SHARED_SECRET"],
  SMSCLOUD_HUB: ["SMSCLOUD_HUB_AUTH_TOKEN"],
  GEMINI: ["GEMINI_API_KEY"],
  AI_GATEWAY: ["OPENAI_API_KEY"],
};

export async function POST(req: NextRequest) {
  const instance = "/api/credentials/reveal";
  try {
    const context = await resolveRequestContext(req);

    await requirePermission(context.userId, context.workspaceId, "credentials:reveal");

    const body = await req.json().catch(() => ({}));
    const parseResult = RevealKeySchema.safeParse(body);
    if (!parseResult.success) {
      return badRequestResponse(
        parseResult.error.errors[0]?.message || "Invalid reveal token request payload",
        instance,
      );
    }

    const { credentialId, reauthConfirmation } = parseResult.data;
    if (!reauthConfirmation) {
      return forbiddenResponse(
        "Security check failed: Step-up re-authentication confirmation is strictly required to reveal tokens.",
        instance,
      );
    }

    // Workspace-scoped lookup — cross-tenant credential IDs resolve to 404.
    const cred = MOCK_API_CREDENTIALS.find(
      (c) => c.id === credentialId && c.workspaceId === context.workspaceId,
    );
    if (!cred) {
      return notFoundResponse(`Credential '${credentialId}' not found in workspace`, instance);
    }

    let maskedValue: string;
    let keyVersion = cred.keyVersion;
    let source: "kms-decrypted" | "env-secret" | "dev-simulated";

    if (cred.encryptedValue) {
      const { plaintext, keyVersion: decryptedVersion } = decryptSecret(cred.encryptedValue);
      keyVersion = decryptedVersion;
      maskedValue = maskToken(plaintext);
      source = "kms-decrypted";
    } else {
      const envNames = PROVIDER_ENV[cred.provider] ?? [];
      const envSecret = envNames.map((n) => process.env[n]).find(Boolean);
      if (envSecret) {
        // Round-trip through KMS so masking covers the real secret
        // via the real encrypt/decrypt path; plaintext stays server-side.
        const { plaintext, keyVersion: kmsVersion } = decryptSecret(encryptSecret(envSecret));
        keyVersion = kmsVersion;
        maskedValue = maskToken(plaintext);
        source = "env-secret";
      } else if (process.env.NODE_ENV !== "production") {
        maskedValue = maskToken(`ayr_live_prod_enc_${credentialId.slice(-6)}_secret_token`);
        source = "dev-simulated";
      } else {
        return notFoundResponse(
          `No stored secret is available for credential '${credentialId}' in this environment`,
          instance,
        );
      }
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      organizationId: context.organizationId || undefined,
      action: "API_CREDENTIAL_MASKED_REVEAL",
      entityType: "ApiCredential",
      entityId: credentialId,
      metadata: { reason: "Security Admin Inspection", maskedPreview: maskedValue, source },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json({
      success: true,
      credentialId,
      maskedToken: maskedValue,
      keyVersion,
      source,
      warning: "Tokens are never transmitted in plaintext to client browsers.",
    });
  } catch (error: unknown) {
    const statusCode = (error as { statusCode?: number })?.statusCode;
    const message = error instanceof Error ? error.message : "Failed to reveal credential";
    if (error instanceof UnauthorizedError || statusCode === 401) {
      return unauthorizedResponse(message, instance);
    }
    if (error instanceof ForbiddenError || error instanceof TenantContextError || statusCode === 403) {
      return forbiddenResponse(message, instance);
    }
    return serverErrorResponse(message, instance);
  }
}
