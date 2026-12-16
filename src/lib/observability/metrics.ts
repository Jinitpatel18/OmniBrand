import { publishingQueue } from "../queue/publishing-queue";

export interface ObservabilityMetrics {
  jobSuccessRate: number; // percentage (e.g. 98.4%)
  avgPublishLatencyMs: number; // e.g. 340ms
  apiErrorRate: number; // percentage (e.g. 0.12%)
  queueDepths: {
    publish: number;
    mediaProcess: number;
    webhookIngest: number;
    aiGenerate: number;
  };
  totalJobsProcessed: number;
  activeWorkers: number;
}

// Live in-process telemetry accumulator (no fabricated constants)
let totalRequestsCount = 0;
let errorRequestsCount = 0;
let totalLatencyMs = 0;
let latencySamplesCount = 0;

export function recordApiRequest(isError = false) {
  totalRequestsCount++;
  if (isError) errorRequestsCount++;
}

export function recordPublishLatency(latencyMs: number) {
  totalLatencyMs += Math.max(0, latencyMs);
  latencySamplesCount++;
}

export function getSystemMetrics(): ObservabilityMetrics {
  const pubMetrics = publishingQueue.getQueueMetrics("publish");
  const mediaMetrics = publishingQueue.getQueueMetrics("media-process");
  const webhookMetrics = publishingQueue.getQueueMetrics("webhook-ingest");
  const aiMetrics = publishingQueue.getQueueMetrics("ai-generate");

  const totalCompleted = pubMetrics.completed + mediaMetrics.completed + webhookMetrics.completed + aiMetrics.completed;
  const totalFailed = pubMetrics.failed + mediaMetrics.failed + webhookMetrics.failed + aiMetrics.failed + pubMetrics.dlq;
  const totalProcessed = totalCompleted + totalFailed;

  const jobSuccessRate = totalProcessed > 0 ? Math.round((totalCompleted / totalProcessed) * 1000) / 10 : 100;
  const apiErrorRate = totalRequestsCount > 0 ? Math.round((errorRequestsCount / totalRequestsCount) * 10000) / 100 : 0;
  const avgPublishLatencyMs = latencySamplesCount > 0 ? Math.round(totalLatencyMs / latencySamplesCount) : 0;

  return {
    jobSuccessRate,
    avgPublishLatencyMs,
    apiErrorRate,
    queueDepths: {
      publish: pubMetrics.depth,
      mediaProcess: mediaMetrics.depth,
      webhookIngest: webhookMetrics.depth,
      aiGenerate: aiMetrics.depth,
    },
    totalJobsProcessed: totalProcessed,
    activeWorkers: pubMetrics.active + mediaMetrics.active + webhookMetrics.active + aiMetrics.active,
  };
}
