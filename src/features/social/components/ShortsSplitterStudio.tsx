"use client";

import React, { useRef, useState } from "react";
import { useAppStore } from "@/store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Scissors,
  Upload,
  Sparkles,
  Play,
  Send,
  CheckCircle2,
  Loader2,
  Film,
  AlertTriangle,
} from "lucide-react";

interface PartItem {
  partNumber: number;
  totalParts: number;
  startSec: number;
  endSec: number;
  isFinal: boolean;
  title: string;
  caption: string;
  endCardText: string;
  hashtags: string[];
  clipUrl?: string;
  status: "PLANNED" | "SLICING" | "UPLOADED" | "PUBLISHED" | "FAILED";
  error?: string;
}

export function ShortsSplitterStudio() {
  const { activeWorkspaceId } = useAppStore();
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState<string>("");
  const [durationSec, setDurationSec] = useState<number>(0);
  const [clipSec, setClipSec] = useState<number>(30);
  const [seriesTitle, setSeriesTitle] = useState<string>("");
  const [topicNotes, setTopicNotes] = useState<string>("");
  const [targetYoutube, setTargetYoutube] = useState<boolean>(true);
  const [targetInstagram, setTargetInstagram] = useState<boolean>(true);
  const [parts, setParts] = useState<PartItem[]>([]);
  const [isPlanning, setIsPlanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setParts([]);
    setVideoFile(file);
    if (!seriesTitle) {
      setSeriesTitle(file.name.replace(/\.[^.]+$/, "").slice(0, 60));
    }
    const objUrl = URL.createObjectURL(file);
    setVideoObjectUrl(objUrl);

    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      setDurationSec(Math.round(probe.duration || 0));
    };
    probe.src = objUrl;
  };

  const handleGeneratePlan = async () => {
    if (!videoFile || durationSec <= 0) {
      setErrorMessage("Please select a valid video file first.");
      return;
    }
    setIsPlanning(true);
    setErrorMessage(null);
    try {
      const platforms = [
        ...(targetYoutube ? ["YOUTUBE"] : []),
        ...(targetInstagram ? ["INSTAGRAM"] : []),
      ];
      const res = await fetch("/api/ai-agents/split-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: seriesTitle.trim() || "OmniBrand Series",
          topic: topicNotes.trim(),
          totalDurationSec: durationSec,
          clipDurationSec: clipSec,
          platforms,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to generate split plan");
      }
      setParts(
        (data.parts || []).map((p: any) => ({
          ...p,
          status: "PLANNED",
        }))
      );
      setStatusMessage(
        `AI Agent split your ${durationSec}s video into ${data.totalParts} parts (${clipSec}s each) with end-card CTAs.`
      );
    } catch (err: any) {
      setErrorMessage(err?.message || "Failed to plan video split");
    } finally {
      setIsPlanning(false);
    }
  };

  /**
   * Renders a segment [startSec..endSec] on a 9:16 vertical 720x1280 canvas with an
   * outro CTA banner ("FOLLOW FOR PART X+1" / "FINAL PART") during the last 2.5s.
   */
  const sliceSegmentInBrowser = async (part: PartItem): Promise<Blob> => {
    return new Promise<Blob>((resolve, reject) => {
      const video = document.createElement("video");
      video.src = videoObjectUrl;
      video.muted = false;
      video.playsInline = true;
      video.crossOrigin = "anonymous";

      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable"));

      const mimeType = MediaRecorder.isTypeSupported("video/mp4")
        ? "video/mp4"
        : "video/webm;codecs=vp8";

      video.onloadedmetadata = () => {
        const stream = canvas.captureStream(30);
        try {
          const vStream = (video as any).captureStream?.();
          if (vStream) {
            vStream.getAudioTracks().forEach((t: MediaStreamTrack) => stream.addTrack(t));
          }
        } catch {
          // Audio capture optional across browsers
        }

        const recorder = new MediaRecorder(stream, { mimeType });
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType.split(";")[0] }));
        };

        video.currentTime = part.startSec;
        video.onseeked = () => {
          recorder.start(250);
          video.play().catch(reject);

          const drawLoop = () => {
            if (video.currentTime >= part.endSec || video.ended) {
              video.pause();
              recorder.stop();
              return;
            }
            // Black vertical backdrop + centered aspect-fit video
            ctx.fillStyle = "#07070c";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            const vw = video.videoWidth || 1280;
            const vh = video.videoHeight || 720;
            const scale = Math.min(canvas.width / vw, canvas.height / vh);
            const dw = vw * scale;
            const dh = vh * scale;
            ctx.drawImage(video, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);

            // Top Part Badge
            ctx.fillStyle = "rgba(7, 7, 12, 0.78)";
            ctx.fillRect(24, 36, 220, 44);
            ctx.fillStyle = "#ffffff";
            ctx.font = "bold 22px system-ui, sans-serif";
            ctx.fillText(`PART ${part.partNumber} / ${part.totalParts}`, 42, 66);

            // Last 2.5 seconds: Burned-in CTA End-Card Banner
            if (part.endSec - video.currentTime <= 2.5) {
              ctx.fillStyle = part.isFinal ? "rgba(16, 185, 129, 0.92)" : "rgba(139, 92, 246, 0.92)";
              ctx.fillRect(40, canvas.height - 210, canvas.width - 80, 110);
              ctx.fillStyle = "#ffffff";
              ctx.font = "bold 30px system-ui, sans-serif";
              ctx.textAlign = "center";
              ctx.fillText(part.endCardText, canvas.width / 2, canvas.height - 144);
              ctx.textAlign = "left";
            }

            requestAnimationFrame(drawLoop);
          };
          requestAnimationFrame(drawLoop);
        };
      };
      video.onerror = () => reject(new Error("Failed to decode video segment"));
    });
  };

  const handleSliceAndUploadAll = async (publishNow: boolean) => {
    if (parts.length === 0) return;
    setIsProcessing(true);
    setErrorMessage(null);

    const platforms = [
      ...(targetYoutube ? ["YOUTUBE"] : []),
      ...(targetInstagram ? ["INSTAGRAM"] : []),
    ];

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      setParts((prev) =>
        prev.map((p) => (p.partNumber === part.partNumber ? { ...p, status: "SLICING" } : p))
      );

      try {
        const blob = await sliceSegmentInBrowser(part);
        const ext = blob.type.includes("mp4") ? "mp4" : "webm";
        const form = new FormData();
        form.append("file", new File([blob], `part-${part.partNumber}.${ext}`, { type: blob.type }));

        const upRes = await fetch("/api/media/upload-public", {
          method: "POST",
          body: form,
        });
        const upData = await upRes.json();
        if (!upRes.ok || !upData.publicUrl) {
          throw new Error(upData.error || "Failed to upload clip to Supabase Storage");
        }

        let finalStatus: PartItem["status"] = "UPLOADED";
        if (publishNow && platforms.length > 0) {
          const pubRes = await fetch("/api/publish", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              idempotencyKey: `idemp_split_${Date.now()}_p${part.partNumber}`,
              campaignId: `split-${Date.now()}`,
              channels: platforms,
              caption: part.caption,
              mediaUrls: [upData.publicUrl],
            }),
          });
          if (pubRes.ok) finalStatus = "PUBLISHED";
        }

        setParts((prev) =>
          prev.map((p) =>
            p.partNumber === part.partNumber
              ? { ...p, clipUrl: upData.publicUrl, status: finalStatus }
              : p
          )
        );
      } catch (err: any) {
        setParts((prev) =>
          prev.map((p) =>
            p.partNumber === part.partNumber
              ? { ...p, status: "FAILED", error: err?.message || "Clip failed" }
              : p
          )
        );
      }
    }

    setIsProcessing(false);
    setStatusMessage(
      publishNow
        ? "Completed slicing, uploading to Supabase Storage, and dispatching to selected channels!"
        : "All clips sliced & uploaded to Supabase Storage!"
    );
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/70 p-6 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Scissors className="h-5 w-5 text-violet-500" />
              <span>AI 30s Shorts &amp; Reels Auto-Splitter</span>
              <Badge variant="brand" size="sm">Agent-Powered</Badge>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Upload a long video (e.g. 3 minutes) → split into 30-second vertical 9:16 clips with burned-in &ldquo;Follow for Next Part&rdquo; / &ldquo;Final Part&rdquo; end-cards → publish to YouTube Shorts &amp; Instagram.
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            Workspace: {activeWorkspaceId ? activeWorkspaceId.slice(0, 8) : "default"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              1. Upload Master Video
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={handleFileChange}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="w-full justify-start text-xs h-10"
            >
              <Upload className="h-4 w-4 mr-2 text-violet-500" />
              <span className="truncate">
                {videoFile ? `${videoFile.name} (${durationSec}s)` : "Choose MP4 / WebM / MOV"}
              </span>
            </Button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              2. Series Title
            </label>
            <input
              type="text"
              value={seriesTitle}
              onChange={(e) => setSeriesTitle(e.target.value)}
              placeholder="e.g. CliniCAll Product Tour"
              className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              3. Clip Length
            </label>
            <select
              value={clipSec}
              onChange={(e) => setClipSec(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value={30}>30 seconds (6 parts for 3 min)</option>
              <option value={45}>45 seconds (4 parts for 3 min)</option>
              <option value={60}>60 seconds (3 parts for 3 min)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <input
            type="text"
            value={topicNotes}
            onChange={(e) => setTopicNotes(e.target.value)}
            placeholder="Optional AI context (e.g. Clinic billing & smart Rx workflow)..."
            className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
          />
          <div className="flex items-center gap-4 flex-wrap">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={targetYoutube}
                onChange={(e) => setTargetYoutube(e.target.checked)}
              />
              YouTube Shorts
            </label>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={targetInstagram}
                onChange={(e) => setTargetInstagram(e.target.checked)}
              />
              Instagram Reels
            </label>
            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={handleGeneratePlan}
              disabled={!videoFile || isPlanning || isProcessing}
              className="ml-auto text-xs font-bold"
            >
              {isPlanning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              )}
              <span>Analyze &amp; Split Plan</span>
            </Button>
          </div>
        </div>

        {statusMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      {parts.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Film className="h-4 w-4 text-violet-500" />
              <span>Generated Parts ({parts.length})</span>
            </h3>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isProcessing}
                onClick={() => handleSliceAndUploadAll(false)}
                className="text-xs font-semibold"
              >
                {isProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Play className="h-3.5 w-3.5 mr-1.5" />}
                <span>Slice &amp; Upload to Storage</span>
              </Button>
              <Button
                type="button"
                variant="brand"
                size="sm"
                disabled={isProcessing}
                onClick={() => handleSliceAndUploadAll(true)}
                className="text-xs font-bold"
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                <span>Slice &amp; Publish All Parts</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {parts.map((part) => (
              <div
                key={part.partNumber}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/70 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Part {part.partNumber}/{part.totalParts} ({part.startSec}s – {part.endSec}s)
                  </span>
                  <Badge
                    variant={
                      part.status === "PUBLISHED" || part.status === "UPLOADED"
                        ? "success"
                        : part.status === "FAILED"
                        ? "danger"
                        : "default"
                    }
                    size="sm"
                  >
                    {part.status}
                  </Badge>
                </div>

                <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">
                  End-Card: &ldquo;{part.endCardText}&rdquo;
                </p>

                <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line line-clamp-4">
                  {part.caption}
                </p>

                {part.clipUrl && (
                  <a
                    href={part.clipUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Preview Uploaded Clip ↗
                  </a>
                )}
                {part.error && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">{part.error}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
