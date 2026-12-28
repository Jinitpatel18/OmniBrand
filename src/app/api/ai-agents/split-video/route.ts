import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { requirePermission, ForbiddenError, UnauthorizedError } from "@/lib/auth/rbac";
import {
  badRequestResponse,
  forbiddenResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from "@/lib/http/problem-details";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SplitVideoSchema = z.object({
  title: z.string().min(1).max(120),
  topic: z.string().max(1000).optional().default(""),
  totalDurationSec: z.number().min(5).max(3600),
  clipDurationSec: z.number().min(10).max(60).default(30),
  platforms: z.array(z.string()).default(["YOUTUBE", "INSTAGRAM"]),
});

export interface VideoPartPlan {
  partNumber: number;
  totalParts: number;
  startSec: number;
  endSec: number;
  isFinal: boolean;
  title: string;
  caption: string;
  endCardText: string;
  hashtags: string[];
}

export async function POST(req: NextRequest) {
  const instance = "/api/ai-agents/split-video";
  try {
    const context = await resolveRequestContext(req);
    await requirePermission(context.userId, context.workspaceId, "content:create");

    const parsed = SplitVideoSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return badRequestResponse(parsed.error.errors[0]?.message || "Invalid split parameters", instance);
    }

    const { title, topic, totalDurationSec, clipDurationSec } = parsed.data;
    const totalParts = Math.max(1, Math.min(20, Math.ceil(totalDurationSec / clipDurationSec)));

    const parts: VideoPartPlan[] = [];
    for (let i = 0; i < totalParts; i++) {
      const partNumber = i + 1;
      const startSec = i * clipDurationSec;
      const endSec = Math.min(totalDurationSec, (i + 1) * clipDurationSec);
      const isFinal = partNumber === totalParts;

      const endCardText = isFinal
        ? `PART ${partNumber}/${totalParts} • FINAL PART`
        : `FOLLOW FOR PART ${partNumber + 1} →`;

      const ctaLine = isFinal
        ? `🎉 Final Part (${partNumber}/${totalParts})! Save & Follow for more!`
        : `👇 Follow for Part ${partNumber + 1} of ${totalParts}!`;

      parts.push({
        partNumber,
        totalParts,
        startSec,
        endSec,
        isFinal,
        title: `${title} (Part ${partNumber}/${totalParts}${isFinal ? " - Final" : ""}) #Shorts`,
        caption: `${title} — Part ${partNumber}/${totalParts}\n${topic ? `${topic}\n\n` : "\n"}${ctaLine}\n\n#Shorts #Reels #Part${partNumber}`,
        endCardText,
        hashtags: ["#Shorts", "#Reels", `#Part${partNumber}`],
      });
    }

    // Optional Gemini enrichment for more engaging per-part hooks
    const geminiKey = process.env.GEMINI_API_KEY || "";
    if (geminiKey && !geminiKey.includes("your_actual") && !geminiKey.includes("mock")) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 9000);
        const prompt = `Create short, punchy social hooks for a ${totalParts}-part video series titled "${title}". Topic: "${topic || title}". Return ONLY a JSON array of ${totalParts} objects with keys: partNumber (number), hook (string, max 12 words).`;
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.7, maxOutputTokens: 600, responseMimeType: "application/json" },
            }),
          }
        );
        clearTimeout(timeoutId);
        if (res.ok) {
          const gData = await res.json().catch(() => null);
          const text = gData?.candidates?.[0]?.content?.parts?.[0]?.text;
          const hooks = text ? JSON.parse(text) : null;
          if (Array.isArray(hooks)) {
            for (const h of hooks) {
              const idx = Number(h?.partNumber) - 1;
              if (parts[idx] && typeof h?.hook === "string" && h.hook.trim()) {
                const p = parts[idx];
                const ctaLine = p.isFinal
                  ? `🎉 Final Part (${p.partNumber}/${p.totalParts})! Save & Follow for more!`
                  : `👇 Follow for Part ${p.partNumber + 1} of ${p.totalParts}!`;
                p.caption = `${h.hook.trim()}\n\n${title} (Part ${p.partNumber}/${p.totalParts})\n${ctaLine}\n\n#Shorts #Reels #Part${p.partNumber}`;
              }
            }
          }
        }
      } catch {
        // Keep deterministic part captions on Gemini timeout
      }
    }

    return NextResponse.json({ success: true, totalParts, parts });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to plan video split", instance);
  }
}
