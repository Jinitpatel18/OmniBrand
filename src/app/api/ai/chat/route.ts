import { NextResponse } from "next/server";
import {
  FALLBACK_ANSWER,
  answerFromKnowledgeBase,
} from "@/lib/landing/project-data";

/**
 * OmniBot endpoint.
 *
 * Previously a placeholder that echoed the user's message back.
 * Now answers from the same project knowledge base the landing-page
 * chatbot uses client-side (src/lib/landing/project-data.ts), so the
 * API and UI can never drift apart. A future RAG/LLM upgrade can
 * retrieve from Supabase/Prisma (campaigns, brands, settings) behind
 * this same { response } contract.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { message?: unknown };
    const message = typeof body.message === "string" ? body.message : "";
    if (!message.trim()) {
      return NextResponse.json({ response: FALLBACK_ANSWER }, { status: 400 });
    }
    const hit = answerFromKnowledgeBase(message);
    return NextResponse.json({
      response: hit?.answer ?? FALLBACK_ANSWER,
      intent: hit?.intent ?? "fallback",
      source: "project-knowledge-base",
    });
  } catch {
    return NextResponse.json({ error: "Failed to process chat" }, { status: 500 });
  }
}
