import { NextResponse } from "next/server";
import { getSystemMetrics } from "@/lib/observability/metrics";
import { CURRENT_KMS_VERSION } from "@/lib/crypto/kms-encryption";
import { createAdminClient } from "@/lib/supabase/admin";
import { publishingQueue } from "@/lib/queue/publishing-queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Enterprise Readiness Probe
 * Verifies live connectivity to essential upstream dependencies before routing traffic.
 */
export async function GET() {
  const metrics = getSystemMetrics();
  const queueMetrics = publishingQueue.getQueueMetrics();

  // 1. Live Database Connectivity Probe & Publish Jobs Telemetry
  const dbStart = Date.now();
  let dbStatus: "CONNECTED" | "DEGRADED" = "CONNECTED";
  let dbLatencyMs = 0;
  let dbError: string | undefined;
  let recentJobs: any[] = [];
  let redisStatus: "CONNECTED" | "DEGRADED" = "CONNECTED";
  let redisError: string | undefined;

  try {
    const supabase = createAdminClient();
    const { error } = await supabase.from("organizations").select("id").limit(1);
    dbLatencyMs = Date.now() - dbStart;
    if (error) {
      dbStatus = "DEGRADED";
      dbError = error.message;
    } else {
      const { data: jobsData } = await supabase
        .from("publish_jobs")
        .select("id, overall_status, channels, attempts, error_message, created_at")
        .order("created_at", { ascending: false })
        .limit(20);
      recentJobs = jobsData || [];
    }
  } catch (err: any) {
    dbStatus = "DEGRADED";
    dbError = err?.message || "Database connection probe failed";
    dbLatencyMs = Date.now() - dbStart;
  }

  try {
    const redisClient = (publishingQueue as any).getRedisClient?.();
    if (redisClient?.ping) {
      await redisClient.ping();
    } else if (!process.env.REDIS_URL) {
      redisStatus = "DEGRADED";
      redisError = "REDIS_URL not configured";
    }
  } catch (err: any) {
    redisStatus = "DEGRADED";
    redisError = err?.message || "Redis connection failed";
  }

  // Merge DB publish_jobs counts into live metrics if in-memory queue is empty (serverless cold start)
  const dbCompleted = recentJobs.filter((j) => j.overall_status === "PUBLISHED").length;
  const dbFailed = recentJobs.filter((j) => j.overall_status === "FAILED" || j.overall_status === "DLQ").length;
  const effectiveTotal = metrics.totalJobsProcessed + recentJobs.length;
  const effectiveSuccessRate =
    effectiveTotal > 0
      ? Math.round(((dbCompleted + (metrics.totalJobsProcessed * metrics.jobSuccessRate) / 100) / effectiveTotal) * 1000) / 10
      : 100;

  // 2. KMS Keyring Health
  const kmsStatus: "INITIALIZED" | "DEGRADED" =
    CURRENT_KMS_VERSION >= 1 ? "INITIALIZED" : "DEGRADED";

  // 3. Queue Subsystem Health
  const queueStatus: "READY" | "DEGRADED" =
    queueMetrics.dlq > 100 ? "DEGRADED" : "READY";

  const dependencies = [
    {
      name: "Database (PostgreSQL / Supabase)",
      status: dbStatus,
      latencyMs: dbLatencyMs,
      ...(dbError ? { error: dbError } : {}),
    },
    {
      name: "Redis (BullMQ)",
      status: redisStatus,
      ...(redisError ? { error: redisError } : {}),
    },
    {
      name: "Publishing Job Queue",
      status: queueStatus,
      depth: queueMetrics.depth,
      dlqCount: queueMetrics.dlq,
    },
    {
      name: "AES-256-GCM KMS Keyring",
      status: kmsStatus,
      activeVersion: CURRENT_KMS_VERSION,
    },
  ];

  const allHealthy = dbStatus === "CONNECTED" && redisStatus === "CONNECTED" && kmsStatus === "INITIALIZED" && queueStatus === "READY";

  return NextResponse.json(
    {
      status: allHealthy ? "READY" : "DEGRADED",
      dependencies,
      metrics: {
        ...metrics,
        totalJobsProcessed: effectiveTotal,
        jobSuccessRate: effectiveSuccessRate,
        dbLatencyMs,
        dbFailedCount: dbFailed,
      },
      queueBreakdown: {
        publish: publishingQueue.getQueueMetrics("publish"),
        mediaProcess: publishingQueue.getQueueMetrics("media-process"),
        webhookIngest: publishingQueue.getQueueMetrics("webhook-ingest"),
        aiGenerate: publishingQueue.getQueueMetrics("ai-generate"),
      },
      failedJobs: [
        ...publishingQueue
          .getAllJobs()
          .filter((j) => j.status === "FAILED" || j.status === "DLQ")
          .map((j) => ({
            id: j.id,
            queue: j.queueName,
            channel: j.data?.channels?.join(", ") || "UNKNOWN",
            attempts: j.attempts,
            errorCode: "ERR_DISPATCH_RETRY",
            errorMessage: j.lastError || "Job failed during dispatch",
            timestamp: new Date(j.createdAt).toLocaleTimeString(),
            status: j.status,
          })),
        ...recentJobs
          .filter((j) => j.overall_status === "FAILED" || j.overall_status === "DLQ")
          .map((j) => ({
            id: j.id,
            queue: "publish",
            channel: Array.isArray(j.channels) ? j.channels.join(", ") : "MULTI",
            attempts: j.attempts || 1,
            errorCode: "ERR_PUBLISH_PERSISTED",
            errorMessage: j.error_message || "Persisted publish failure",
            timestamp: new Date(j.created_at).toLocaleTimeString(),
            status: j.overall_status,
          })),
      ],
      timestamp: new Date().toISOString(),
    },
    { status: allHealthy ? 200 : 503 }
  );
}
