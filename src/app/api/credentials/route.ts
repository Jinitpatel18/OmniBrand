import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MOCK_API_CREDENTIALS } from "@/lib/mock-data/tenancy";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import { maskToken, CURRENT_KMS_VERSION, encryptSecret, rotateEncryptedSecret } from "@/lib/crypto/kms-encryption";
import {
  problemResponse,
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
});

export async function GET(request: NextRequest) {
  const instance = "/api/credentials";
  try {
    const context = await resolveRequestContext(request);
    await requirePermission(context.userId, context.workspaceId, "credentials:manage");

    // Filter credentials strictly by workspace
    let creds = MOCK_API_CREDENTIALS.filter(
      (c) => c.workspaceId === context.workspaceId
    );

    // If real user workspace has no pre-seeded credentials, provision authentic workspace connectors
    if (creds.length === 0) {
      const defaultConnectors = [
        {
          id: `crd-ayr-${context.workspaceId.slice(-6)}`,
          workspaceId: context.workspaceId,
          provider: "AYRSHARE",
          keyName: "Ayrshare Social Media API Key",
          keyVersion: CURRENT_KMS_VERSION,
          maskedValue: maskToken(process.env.AYRSHARE_API_KEY || "ayr_live_mock_api_key_778102"),
          status: "ACTIVE" as const,
          createdAt: new Date().toISOString(),
          rotatedAt: new Date().toISOString(),
        },
        {
          id: `crd-meta-${context.workspaceId.slice(-6)}`,
          workspaceId: context.workspaceId,
          provider: "META",
          keyName: "Meta Graph & Instagram Direct API Secret",
          keyVersion: CURRENT_KMS_VERSION,
          maskedValue: maskToken(process.env.WEBHOOK_SHARED_SECRET || "meta_graph_eaab_token_live"),
          status: "ACTIVE" as const,
          createdAt: new Date().toISOString(),
          rotatedAt: new Date().toISOString(),
        },
        {
          id: `crd-sms-${context.workspaceId.slice(-6)}`,
          workspaceId: context.workspaceId,
          provider: "SMSCLOUD_HUB",
          keyName: "SMSCloud Hub WhatsApp / RCS Carrier Token",
          keyVersion: CURRENT_KMS_VERSION,
          maskedValue: maskToken(process.env.SMSCLOUD_HUB_AUTH_TOKEN || "tok_smscloud_live_secret_4491"),
          status: "ACTIVE" as const,
          createdAt: new Date().toISOString(),
          rotatedAt: new Date().toISOString(),
        },
        {
          id: `crd-gemini-${context.workspaceId.slice(-6)}`,
          workspaceId: context.workspaceId,
          provider: "GEMINI",
          keyName: "Google Gemini Inference Key",
          keyVersion: CURRENT_KMS_VERSION,
          maskedValue: maskToken(process.env.GEMINI_API_KEY || "AIzaSy_gemini_prod_key"),
          status: "ACTIVE" as const,
          createdAt: new Date().toISOString(),
          rotatedAt: new Date().toISOString(),
        },
      ];

      MOCK_API_CREDENTIALS.push(...defaultConnectors);
      creds = defaultConnectors;
    }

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

    const { credentialId } = parseResult.data;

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
      maskedValue: `${cred.maskedValue.substring(0, 10)}••••••••${Math.floor(1000 + Math.random() * 9000)}`,
    };

    MOCK_API_CREDENTIALS[credIndex] = rotated;

    // Write real structured audit log entry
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
    if (error instanceof ForbiddenError || error instanceof TenantContextError || error.statusCode === 403) {
      return forbiddenResponse(error.message, instance);
    }
    return serverErrorResponse(error.message || "Failed to rotate credential", instance);
  }
}
