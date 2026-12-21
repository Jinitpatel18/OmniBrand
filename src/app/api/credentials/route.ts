import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_REGEX } from "@/lib/db/tenant-resolver";
import { MOCK_API_CREDENTIALS } from "@/lib/mock-data/tenancy";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import { maskToken, CURRENT_KMS_VERSION, encryptSecret, rotateEncryptedSecret } from "@/lib/crypto/kms-encryption";
import {
  unauthorizedResponse,
  forbiddenResponse,
  notFoundResponse,
  badRequestResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const RotateKeySchema = z.object({
  credentialId: z.string().min(1, "credentialId is required"),
  newRawToken: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const instance = "/api/credentials";
  try {
    const context = await resolveRequestContext(request);
    await requirePermission(context.userId, context.workspaceId, "credentials:manage");

    if (UUID_REGEX.test(context.workspaceId)) {
      const supabaseAdmin = createAdminClient();
      const { data: dbCreds, error } = await supabaseAdmin
        .from("api_credentials")
        .select("id, workspace_id, provider, key_name, masked_value, key_version, status, rotated_at, last_used_at, created_at")
        .eq("workspace_id", context.workspaceId)
        .order("created_at", { ascending: true });

      if (!error && dbCreds) {
        if (dbCreds.length === 0) {
          const seedRows = [
            {
              workspace_id: context.workspaceId,
              provider: "AYRSHARE",
              key_name: "Ayrshare Social Media API Key",
              raw: process.env.AYRSHARE_API_KEY || "ayr_not_configured",
            },
            {
              workspace_id: context.workspaceId,
              provider: "META",
              key_name: "Meta Graph & Instagram Direct API Secret",
              raw: process.env.META_APP_SECRET || "meta_not_configured",
            },
            {
              workspace_id: context.workspaceId,
              provider: "SMSCLOUD_HUB",
              key_name: "SMSCloud Hub WhatsApp / RCS / SMS Token",
              raw: process.env.SMSCLOUD_HUB_AUTH_TOKEN || "smscloud_not_configured",
            },
          ].map((item) => ({
            workspace_id: item.workspace_id,
            provider: item.provider,
            key_name: item.key_name,
            masked_value: maskToken(item.raw),
            encrypted_value: encryptSecret(item.raw, CURRENT_KMS_VERSION),
            key_version: CURRENT_KMS_VERSION,
            status: "ACTIVE",
          }));

          const { data: inserted } = await supabaseAdmin
            .from("api_credentials")
            .insert(seedRows)
            .select("id, workspace_id, provider, key_name, masked_value, key_version, status, rotated_at, last_used_at, created_at");

          const mapped = (inserted || []).map((c: any) => ({
            id: c.id,
            workspaceId: c.workspace_id,
            provider: c.provider,
            keyName: c.key_name,
            maskedValue: c.masked_value,
            keyVersion: c.key_version,
            status: c.status,
            rotatedAt: c.rotated_at,
            createdAt: c.created_at,
          }));

          return NextResponse.json({
            workspaceId: context.workspaceId,
            credentials: mapped,
            count: mapped.length,
          });
        }

        const mapped = dbCreds.map((c: any) => ({
          id: c.id,
          workspaceId: c.workspace_id,
          provider: c.provider,
          keyName: c.key_name,
          maskedValue: c.masked_value,
          keyVersion: c.key_version,
          status: c.status,
          rotatedAt: c.rotated_at,
          createdAt: c.created_at,
        }));

        return NextResponse.json({
          workspaceId: context.workspaceId,
          credentials: mapped,
          count: mapped.length,
        });
      }
    }

    // Fallback for non-UUID dev/test fixtures
    const creds = MOCK_API_CREDENTIALS.filter(
      (c) => c.workspaceId === context.workspaceId
    );

    return NextResponse.json({
      workspaceId: context.workspaceId,
      credentials: creds,
      count: creds.length,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err.message, instance);
  }
}

export async function POST(request: NextRequest) {
  const instance = "/api/credentials";
  try {
    const context = await resolveRequestContext(request);
    await requirePermission(context.userId, context.workspaceId, "credentials:rotate");

    const body = await request.json().catch(() => ({}));
    const parseResult = RotateKeySchema.safeParse(body);
    if (!parseResult.success) {
      return badRequestResponse("Invalid key rotation request payload", instance);
    }

    const { credentialId, newRawToken } = parseResult.data;

    if (UUID_REGEX.test(context.workspaceId) && UUID_REGEX.test(credentialId)) {
      const supabaseAdmin = createAdminClient();
      const { data: existing } = await supabaseAdmin
        .from("api_credentials")
        .select("*")
        .eq("id", credentialId)
        .eq("workspace_id", context.workspaceId)
        .maybeSingle();

      if (!existing) {
        return notFoundResponse(`Credential '${credentialId}' not found in workspace`, instance);
      }

      let newEncryptedValue = existing.encrypted_value;
      let newMaskedValue = existing.masked_value;
      let nextVersion = existing.key_version + 1;

      if (newRawToken) {
        newEncryptedValue = encryptSecret(newRawToken, CURRENT_KMS_VERSION);
        newMaskedValue = maskToken(newRawToken);
      } else {
        const rotated = rotateEncryptedSecret(existing.encrypted_value);
        newEncryptedValue = rotated.newPayload;
      }

      const rotatedAt = new Date().toISOString();
      const { data: updated, error: updateErr } = await supabaseAdmin
        .from("api_credentials")
        .update({
          encrypted_value: newEncryptedValue,
          masked_value: newMaskedValue,
          key_version: nextVersion,
          rotated_at: rotatedAt,
        })
        .eq("id", credentialId)
        .eq("workspace_id", context.workspaceId)
        .select("id, workspace_id, provider, key_name, masked_value, key_version, status, rotated_at, created_at")
        .single();

      if (updateErr || !updated) {
        return serverErrorResponse(updateErr?.message || "Failed to rotate credential", instance);
      }

      const auditRecord = await writeAuditLog({
        workspaceId: context.workspaceId,
        actorId: context.userId,
        organizationId: context.organizationId,
        action: "API_KEY_ROTATED",
        entityType: "ApiCredential",
        entityId: credentialId,
        metadata: {
          provider: updated.provider,
          newKeyVersion: updated.key_version,
          rotatedAt,
        },
        ipAddress: context.ipAddress,
      });

      return NextResponse.json({
        success: true,
        credential: {
          id: updated.id,
          workspaceId: updated.workspace_id,
          provider: updated.provider,
          keyName: updated.key_name,
          maskedValue: updated.masked_value,
          keyVersion: updated.key_version,
          status: updated.status,
          rotatedAt: updated.rotated_at,
          createdAt: updated.created_at,
        },
        auditLog: auditRecord,
      });
    }

    const credIndex = MOCK_API_CREDENTIALS.findIndex(
      (c) => c.id === credentialId && c.workspaceId === context.workspaceId
    );

    if (credIndex === -1) {
      return notFoundResponse(`Credential '${credentialId}' not found in workspace`, instance);
    }

    const cred = MOCK_API_CREDENTIALS[credIndex];
    const rotated = {
      ...cred,
      keyVersion: cred.keyVersion + 1,
      rotatedAt: new Date().toISOString(),
      maskedValue: newRawToken ? maskToken(newRawToken) : `${cred.maskedValue.substring(0, 10)}••••••••${Math.floor(1000 + Math.random() * 9000)}`,
    };

    MOCK_API_CREDENTIALS[credIndex] = rotated;

    const auditRecord = await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      organizationId: context.organizationId,
      action: "API_KEY_ROTATED",
      entityType: "ApiCredential",
      entityId: credentialId,
      metadata: {
        provider: cred.provider,
        newKeyVersion: rotated.keyVersion,
        rotatedAt: rotated.rotatedAt,
      },
      ipAddress: context.ipAddress,
    });

    return NextResponse.json({
      success: true,
      credential: rotated,
      auditLog: auditRecord,
    });
  } catch (error: any) {
    if (error instanceof UnauthorizedError || error.statusCode === 401) {
      return unauthorizedResponse(error.message, instance);
    }
    if (error instanceof ForbiddenError || errIsTenantOr403(error)) {
      return forbiddenResponse(error.message, instance);
    }
    return serverErrorResponse(error.message || "Failed to rotate credential", instance);
  }
}

function errIsTenantOr403(err: any): boolean {
  return err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403;
}
