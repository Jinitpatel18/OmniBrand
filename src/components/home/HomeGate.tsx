"use client";

/**
 * Client gate for the home route (P1 perf/SEO, 2026-12-16).
 *
 * Previously src/app/page.tsx was one big client component whose
 * first render was a spinner (mounted gate) — search engines and
 * first paint saw nothing but a loader. Now:
 * - page.tsx is a SERVER component, so the landing HTML is rendered
 *   on the server (SEO + fast LCP).
 * - This gate's initial render matches that server HTML exactly
 *   (landing + chatbot), avoiding hydration mismatch. Only after
 *   mount (Zustand persist rehydrated) does an authenticated user
 *   swap to the app workspace — same trade-off every client-gated
 *   SaaS home makes, without blocking crawlers or LCP.
 * - Heavy, below-the-fold-ish pieces lazy-load via next/dynamic:
 *   AuthPortal and BrandKitManager chunks only load when needed;
 *   the robot chatbot chunk loads after the main bundle.
 */

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AuthPortal } from "@/components/auth/AuthPortal";
import { LandingPage } from "@/components/landing/LandingPage";
import { useAppStore } from "@/store";

const BrandKitManager = dynamic(
  () => import("@/features/brand-workspace/components/BrandKitManager").then((m) => m.BrandKitManager),
  { ssr: false },
);
const ChatBot = dynamic(
  () => import("@/components/chat/ChatBot").then((m) => m.ChatBot),
  { ssr: false },
);

export function HomeGate() {
  const { isAuthenticated } = useAppStore();
  const [mounted, setMounted] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<"SIGN_IN" | "SIGN_UP">("SIGN_UP");
  const router = useRouter();

  useEffect(() => { setMounted(true); }, []);

  // Authenticated (post-hydration only — server/first paint is the landing).
  if (mounted && isAuthenticated) {
    return <BrandKitManager />;
  }

  if (showAuth) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowAuth(false)}
          className="fixed left-4 top-4 z-50 rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-slate-700 shadow-md ring-1 ring-slate-200 backdrop-blur transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
        >
          ← Back to Home
        </button>
        <AuthPortal initialMode={authMode} />
      </div>
    );
  }

  return (
    <>
      <LandingPage
        onGetStarted={() => router.push("/sign-up")}
        onViewDemo={() => router.push("/signin")}
      />
      <ChatBot />
    </>
  );
}
