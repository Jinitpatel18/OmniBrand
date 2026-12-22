import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { publishingQueue } from "@/lib/queue/publishing-queue";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/cron/publish
 * Executes any QUEUED publish_jobs whose scheduled_at <= now().
 * Called by Vercel Cron (vercel.json) and optionally by authenticated clients
 * so scheduled Facebook/Instagram posts publish on time without a separate Docker worker.
 */
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  // If CRON_SECRET is configured and request is external cron, allow Bearer match;
  // also allow authenticated user sessions (validated by middleware or cookie).
  if (cronSecret && authHeader && authHeader !== `Bearer ${cronSecret}`) {
    // Allow normal app users through; only reject invalid explicit cron Bearer tokens
    if (!req.headers.get("x-user-id")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const supabaseAdmin = createAdminClient();
    const nowIso = new Date().toISOString();

    const { data: dueJobs, error } = await supabaseAdmin
      .from("publish_jobs")
      .select("*")
      .eq("overall_status", "QUEUED")
      .lte("scheduled_at", nowIso)
      .order("scheduled_at", { ascending: true })
      .limit(10);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const processed: Array<{ id: string; status: string }> = [];

    for (const row of dueJobs || []) {
      const job = publishingQueue.enqueue(
        "publish",
        row.workspace_id,
        {
          campaignId: row.campaign_id || "cmp-scheduled",
          contentItemId: "cnt-scheduled",
          channels: Array.isArray(row.channels) ? row.channels : [],
          caption: row.caption || "",
          mediaUrls: Array.isArray(row.media_urls) ? row.media_urls : [],
        },
        row.idempotency_key,
        row.id
      );

      const result = await publishingQueue.processPublishJob(job.id);
      const errMsg =
        result.channelResults.map((r) => r.errorMessage).filter(Boolean).join("; ") || null;

      await supabaseAdmin
        .from("publish_jobs")
        .update({
          overall_status: result.overallStatus,
          channel_results: result.channelResults,
          attempts: (row.attempts || 0) + 1,
          error_message: errMsg,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);

      processed.push({ id: row.id, status: result.overallStatus });
    }

    return NextResponse.json({
      success: true,
      processedCount: processed.length,
      processed,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Cron publish failed" }, { status: 500 });
  }
}
