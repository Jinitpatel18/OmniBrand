/**
 * OmniBrand scheduling worker (Docker service: `worker`).
 *
 * The database IS the queue: this process polls `publish_jobs` for
 *   - QUEUED rows whose scheduled_at is due (or null = immediate), and
 *   - FAILED rows whose next_retry_at has passed (attempts < max_attempts).
 * Each row is claimed atomically (status flip via updateMany), so running
 * one replica is safe and restarts never lose or duplicate jobs.
 *
 * Publishing itself reuses the in-memory publishingQueue + adapter
 * registry (Meta Graph API for FACEBOOK/INSTAGRAM, Ayrshare fallback),
 * so the web process and the worker share one code path.
 *
 * Run:  npm run worker          (loop forever)
 *       npm run worker -- --once (process one batch and exit; cron-friendly)
 * Env:  WORKER_POLL_MS (default 10000), WORKER_BATCH_SIZE (default 10)
 */
// Load .env when run outside Docker (Docker injects env directly).
// Dynamic imports below ensure env is present before Prisma/KMS read it.
try {
  (process as any).loadEnvFile?.(".env");
} catch {
  /* .env optional when env is injected by the host */
}

type PrismaClient = typeof import("@/lib/db/prisma-tenant").prisma;
type PublishingQueue = typeof import("@/lib/queue/publishing-queue").publishingQueue;
let prisma: PrismaClient;
let publishingQueue: PublishingQueue;

const POLL_MS = Number(process.env.WORKER_POLL_MS ?? 10_000);
const BATCH = Number(process.env.WORKER_BATCH_SIZE ?? 10);
const MAX_BACKOFF = Number(process.env.WORKER_BACKOFF_MAX_MS ?? 300_000); // Default to 5 minutes
const ONCE = process.argv.includes("--once");
let stopping = false;

function backoffMs(attempt: number): number {
  const base = Math.min(MAX_BACKOFF, 1000 * Math.pow(2, attempt));
  return base + Math.floor(Math.random() * 500);
}

async function claimDueJobs() {
  const now = new Date();
  const due = await prisma.publishJob.findMany({
    where: {
      OR: [
        { overall_status: "QUEUED", OR: [{ scheduled_at: null }, { scheduled_at: { lte: now } }] },
        { overall_status: "FAILED", next_retry_at: { lte: now } },
      ],
    },
    orderBy: [{ scheduled_at: "asc" }, { created_at: "asc" }],
    take: BATCH,
  });

  const claimed: typeof due = [];
  for (const job of due) {
    if (job.overall_status === "FAILED" && job.attempts >= job.max_attempts) continue;
    // Atomic claim: only one worker wins this flip.
    const claim = await prisma.publishJob.updateMany({
      where: { id: job.id, overall_status: { in: ["QUEUED", "FAILED"] } },
      data: { overall_status: "PROCESSING", updated_at: new Date() },
    });
    if (claim.count === 1) claimed.push(job);
  }
  return claimed;
}

async function processJob(job: Awaited<ReturnType<typeof claimDueJobs>>[number]) {
  const queueJob = publishingQueue.enqueue(
    "publish",
    job.workspace_id,
    {
      campaignId: job.campaign_id ?? "cmp-scheduled",
      contentItemId: job.id,
      channels: job.channels,
      caption: job.caption ?? "",
      mediaUrls: job.media_urls,
    },
    job.idempotency_key ?? undefined,
    job.id
  );

  const result = await publishingQueue.processPublishJob(queueJob.id);
  const attempts = job.attempts + 1;

  if (result.overallStatus === "FAILED") {
    const exhausted = attempts >= job.max_attempts;
    await prisma.publishJob.update({
      where: { id: job.id },
      data: {
        overall_status: exhausted ? "DLQ" : "FAILED",
        attempts,
        channel_results: result.channelResults as any,
        next_retry_at: exhausted ? null : new Date(Date.now() + backoffMs(attempts)),
        error_message: result.channelResults.map((r) => r.errorMessage).filter(Boolean).join("; ") || null,
        updated_at: new Date(),
      },
    });
  } else {
    await prisma.publishJob.update({
      where: { id: job.id },
      data: {
        overall_status: result.overallStatus, // PUBLISHED | PARTIAL | DLQ
        attempts,
        channel_results: result.channelResults as any,
        next_retry_at: null,
        error_message: null,
        updated_at: new Date(),
      },
    });
  }
  console.log(`[worker] job ${job.id} -> ${result.overallStatus} (attempt ${attempts}/${job.max_attempts})`);
}

async function tick() {
  const jobs = await claimDueJobs();
  for (const job of jobs) {
    try {
      await processJob(job);
    } catch (err) {
      console.error(`[worker] job ${job.id} crashed:`, err);
      await prisma.publishJob
        .update({
          where: { id: job.id },
          data: {
            overall_status: "FAILED",
            attempts: { increment: 1 },
            next_retry_at: new Date(Date.now() + backoffMs(job.attempts + 1)),
            error_message: err instanceof Error ? err.message : String(err),
            updated_at: new Date(),
          },
        })
        .catch(() => undefined);
    }
  }
  return jobs.length;
}

async function main() {
  ({ prisma } = await import("@/lib/db/prisma-tenant"));
  ({ publishingQueue } = await import("@/lib/queue/publishing-queue"));
  console.log(`[worker] OmniBrand scheduler started (poll ${POLL_MS}ms, batch ${BATCH}${ONCE ? ", once" : ""})`);
  if (ONCE) {
    const n = await tick();
    console.log(`[worker] processed ${n} due job(s) — exiting`);
    await prisma.$disconnect();
    process.exit(0);
  }
  process.on("SIGTERM", () => { stopping = true; });
  process.on("SIGINT", () => { stopping = true; });
  while (!stopping) {
    try {
      await tick();
    } catch (err) {
      console.error("[worker] poll error:", err);
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  console.log("[worker] shutting down");
  await prisma.$disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("[worker] fatal:", err);
  process.exit(1);
});
