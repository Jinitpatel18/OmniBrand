import { createAdminClient } from "@/lib/supabase/admin";

export interface AuditLogEntry {
  organizationId?: string;
  workspaceId: string;
  actorId?: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

// In-memory buffer for fast non-blocking audit logging & fallback
const IN_MEMORY_AUDIT_LOGS: Array<AuditLogEntry & { id: string; createdAt: string }> = [];

/**
 * Persists an audit log entry strictly scoped by workspaceId to Supabase & stdout.
 */
export async function writeAuditLog(entry: AuditLogEntry) {
  const record = {
    id: `aud-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    organizationId: entry.organizationId || undefined,
    workspaceId: entry.workspaceId,
    actorId: entry.actorId || "usr-system",
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    metadata: entry.metadata || {},
    ipAddress: entry.ipAddress || "127.0.0.1",
    createdAt: new Date().toISOString(),
  };

  IN_MEMORY_AUDIT_LOGS.unshift(record);
  if (IN_MEMORY_AUDIT_LOGS.length > 500) {
    IN_MEMORY_AUDIT_LOGS.pop();
  }

  // Persist to Supabase audit_logs table (non-blocking if DB unavailable in unit tests)
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const supabaseAdmin = createAdminClient();
      await supabaseAdmin.from("audit_logs").insert({
        organization_id: record.organizationId ?? null,
        workspace_id: record.workspaceId,
        actor_id: record.actorId,
        action: record.action,
        entity_type: record.entityType,
        entity_id: record.entityId,
        metadata: record.metadata,
        ip_address: record.ipAddress,
      });
    }
  } catch (err) {
    console.warn("[AUDIT_LOG_DB_WARN]", err);
  }

  // Also log structured JSON to stdout for log aggregators (e.g. Datadog / CloudWatch)
  console.log(
    JSON.stringify({
      level: "info",
      type: "AUDIT_LOG",
      timestamp: record.createdAt,
      workspaceId: record.workspaceId,
      actorId: record.actorId,
      action: record.action,
      entityType: record.entityType,
      entityId: record.entityId,
      metadata: record.metadata,
    })
  );

  return record;
}

export function getRecentAuditLogs(workspaceId: string, limit = 50) {
  return IN_MEMORY_AUDIT_LOGS.filter((l) => l.workspaceId === workspaceId).slice(0, limit);
}
