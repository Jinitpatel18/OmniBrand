import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { MOCK_CRM_CONTACTS } from "@/lib/mock-data/crm";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { resolveTenantWorkspace, UUID_REGEX } from "@/lib/db/tenant-resolver";
import { writeAuditLog } from "@/lib/audit/audit-logger";
import {
  badRequestResponse,
  forbiddenResponse,
  notFoundResponse,
  serverErrorResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CreateContactSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  company: z.string().optional(),
  lifecycleStage: z.enum(["LEAD", "MQL", "SQL", "OPPORTUNITY", "CUSTOMER", "CHURNED"]).default("LEAD"),
  consentStatus: z.enum(["OPTED_IN", "OPTED_OUT", "PENDING"]).default("OPTED_IN"),
  leadScore: z.number().int().min(0).max(100).default(50),
  attributedRevenue: z.number().min(0).default(0),
  source: z.string().default("Website Enquiry"),
  brandId: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const instance = "/api/contacts";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);

    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    const supabaseAdmin = createAdminClient();
    let dbContacts: any[] | null = null;
    let queryError: any = null;

    try {
      const res = await supabaseAdmin
        .from("contacts")
        .select("*")
        .eq("workspace_id", workspace.id)
        .order("created_at", { ascending: false });

      dbContacts = res.data;
      queryError = res.error;
    } catch (err) {
      queryError = err;
    }

    if (queryError) {
      if (process.env.NODE_ENV === "production") {
        console.error("[CONTACTS_GET_ERROR]", queryError);
        return serverErrorResponse(queryError.message || "Database query failed", instance);
      }
      console.warn("[CONTACTS_GET_DEV_FALLBACK]", queryError);
    }

    let contacts = dbContacts || [];
    if (contacts.length === 0 && process.env.NODE_ENV !== "production") {
      contacts = MOCK_CRM_CONTACTS.map((c) => ({
        ...c,
        workspaceId: context.workspaceId,
      }));
    }

    return NextResponse.json({
      success: true,
      workspaceId: context.workspaceId,
      contacts,
      totalCount: contacts.length,
    });
  } catch (err: any) {
    if (err instanceof TenantContextError) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[CONTACTS_GET_ERROR]", err);
    return serverErrorResponse(err.message || "Failed to fetch CRM contacts", instance);
  }
}

export async function POST(request: NextRequest) {
  const instance = "/api/contacts";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);

    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    const body = await request.json().catch(() => ({}));
    const parsed = CreateContactSchema.safeParse(body);
    if (!parsed.success) {
      return badRequestResponse("Validation failed for contact payload", instance);
    }

    const data = parsed.data;
    const supabaseAdmin = createAdminClient();

    const insertPayload: any = {
      workspace_id: workspace.id,
      name: data.name,
      email: data.email || null,
      phone: data.phone || null,
      company: data.company || null,
      lifecycle_stage: data.lifecycleStage,
      consent_status: data.consentStatus,
      lead_score: data.leadScore,
      attributed_revenue: data.attributedRevenue,
      source: data.source,
    };

    if (data.brandId && UUID_REGEX.test(data.brandId)) {
      insertPayload.brand_id = data.brandId;
    }

    const { data: newContact, error: insertError } = await supabaseAdmin
      .from("contacts")
      .insert(insertPayload)
      .select()
      .single();

    if (insertError) {
      if (process.env.NODE_ENV === "production") {
        console.error("[CONTACTS_POST_DB_ERROR]", insertError);
        return serverErrorResponse(insertError.message || "Failed to persist contact", instance);
      }
      console.warn("[CONTACTS_POST_DB_WARN]", insertError);
      return NextResponse.json({
        success: true,
        contact: {
          id: `cnt-mem-${Date.now()}`,
          workspaceId: context.workspaceId,
          ...data,
          createdAt: new Date().toISOString(),
        },
      });
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "CRM_CONTACT_CREATED",
      entityType: "Contact",
      entityId: newContact.id,
      metadata: { name: newContact.name, lifecycleStage: newContact.lifecycle_stage },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({
      success: true,
      contact: newContact,
    }, { status: 201 });
  } catch (err: any) {
    if (err instanceof TenantContextError) {
      return forbiddenResponse(err.message, instance);
    }
    console.error("[CONTACTS_POST_ERROR]", err);
    return serverErrorResponse(err.message || "Failed to create CRM contact", instance);
  }
}

const UpdateContactSchema = z.object({
  id: z.string().min(1, "Contact id is required"),
  lifecycleStage: z.enum(["LEAD", "MQL", "SQL", "OPPORTUNITY", "CUSTOMER", "CHURNED"]).optional(),
  leadScore: z.number().int().min(0).max(100).optional(),
  attributedRevenue: z.number().min(0).optional(),
  consentStatus: z.enum(["OPTED_IN", "OPTED_OUT", "PENDING"]).optional(),
  company: z.string().optional(),
});

export async function PATCH(request: NextRequest) {
  const instance = "/api/contacts";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    const body = await request.json().catch(() => ({}));
    const parsed = UpdateContactSchema.safeParse(body);
    if (!parsed.success) {
      return badRequestResponse(parsed.error.errors[0]?.message || "Validation failed", instance);
    }

    const { id, lifecycleStage, leadScore, attributedRevenue, consentStatus, company } = parsed.data;
    if (!UUID_REGEX.test(id)) {
      return badRequestResponse("Valid contact UUID 'id' is required", instance);
    }

    const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (lifecycleStage !== undefined) updatePayload.lifecycle_stage = lifecycleStage;
    if (leadScore !== undefined) updatePayload.lead_score = leadScore;
    if (attributedRevenue !== undefined) updatePayload.attributed_revenue = attributedRevenue;
    if (consentStatus !== undefined) updatePayload.consent_status = consentStatus;
    if (company !== undefined) updatePayload.company = company;

    const supabaseAdmin = createAdminClient();
    const { data: updated, error } = await supabaseAdmin
      .from("contacts")
      .update(updatePayload)
      .eq("id", id)
      .eq("workspace_id", workspace.id)
      .select("*")
      .single();

    if (error || !updated) {
      return serverErrorResponse(error?.message || "Failed to update contact", instance);
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "CRM_CONTACT_UPDATED",
      entityType: "Contact",
      entityId: id,
      metadata: updatePayload,
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({ success: true, contact: updated });
  } catch (err: any) {
    if (err instanceof TenantContextError) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to update CRM contact", instance);
  }
}

export async function DELETE(request: NextRequest) {
  const instance = "/api/contacts";
  try {
    const context = await resolveRequestContext(request);
    const workspace = await resolveTenantWorkspace(context.workspaceId, context.organizationId);
    if (!workspace) {
      return notFoundResponse(`Workspace '${context.workspaceId}' not found`, instance);
    }

    const id = new URL(request.url).searchParams.get("id") || "";
    if (!UUID_REGEX.test(id)) {
      return badRequestResponse("Valid contact UUID 'id' is required", instance);
    }

    const supabaseAdmin = createAdminClient();
    const { error } = await supabaseAdmin
      .from("contacts")
      .delete()
      .eq("id", id)
      .eq("workspace_id", workspace.id);

    if (error) {
      return serverErrorResponse(error.message || "Failed to delete contact", instance);
    }

    await writeAuditLog({
      workspaceId: context.workspaceId,
      actorId: context.userId,
      action: "CRM_CONTACT_DELETED",
      entityType: "Contact",
      entityId: id,
      metadata: { deletedId: id },
      ipAddress: context.ipAddress,
    }).catch(() => undefined);

    return NextResponse.json({ success: true, deletedId: id });
  } catch (err: any) {
    if (err instanceof TenantContextError) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to delete CRM contact", instance);
  }
}
