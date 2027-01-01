"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { TopBar } from "./TopBar";
import { AmbientBackdrop } from "./AmbientBackdrop";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useAppStore } from "@/store";
import { cn } from "@/lib/utils";

// Heavy overlays load on demand, only when the user opens them.
// This keeps the first page load small and fast.
const CampaignComposerWizard = dynamic(
  () =>
    import("@/features/composer/components/CampaignComposerWizard").then(
      (m) => m.CampaignComposerWizard
    ),
  { ssr: false }
);
const SettingsModal = dynamic(
  () => import("@/components/modals/SettingsModal").then((m) => m.SettingsModal),
  { ssr: false }
);
const OnboardingWizard = dynamic(
  () => import("@/components/auth/OnboardingWizard").then((m) => m.OnboardingWizard),
  { ssr: false }
);
const AuthPortal = dynamic(
  () => import("@/components/auth/AuthPortal").then((m) => m.AuthPortal),
  { ssr: false }
);

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    sidebarCollapsed,
    theme,
    setTheme,
    brands,
    activeBrandId,
    applyBrandColorsToDom,
    isAuthenticated,
    login,
    createModalOpen,
    settingsModalOpen,
    onboardingOpen,
  } = useAppStore();
  const [mounted, setMounted] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const pathname = usePathname();

  // 1. Initial Data & Session Sync (Mount only - eliminates infinite polling loops)
  useEffect(() => {
    setMounted(true);

    try {
      const savedTheme = window.localStorage.getItem("omnibrand-theme");
      if (savedTheme === "dark" || savedTheme === "light") {
        setTheme(savedTheme);
      }
    } catch {
      // ignore
    }

    // Sync session from Supabase/server cookies if available, then fetch tenancy
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated && data.user) {
          login({
            email: data.user.email,
            name: data.user.name,
          });
          useAppStore.getState().fetchTenancyData();
          // Process any due scheduled publish_jobs when app is open
          fetch("/api/cron/publish").catch(() => undefined);
        }
      })
      .catch(() => {})
      .finally(() => setSessionChecked(true));
  }, [login, setTheme]);

  // 2. Theme synchronization (only after mount so we don't flash light mode over dark)
  useEffect(() => {
    if (!mounted) return;
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
      document.documentElement.classList.remove("light");
    } else {
      document.documentElement.classList.remove("dark");
      document.documentElement.classList.add("light");
    }
  }, [theme, mounted]);

  // 3. Active brand CSS tokens synchronization
  useEffect(() => {
    const activeBrand = brands.find((b) => b.id === activeBrandId) || brands[0];
    if (activeBrand) {
      applyBrandColorsToDom(activeBrand);
    }
  }, [brands, activeBrandId, applyBrandColorsToDom]);

  const PUBLIC_PATHS = new Set([
    "/",
    "/signin",
    "/sign-up",
    "/privacy-policy",
    "/terms",
    "/data-deletion",
  ]);
  const isPublicPath = PUBLIC_PATHS.has(pathname);

  // Render public routes immediately on SSR & first paint so crawlers (Googlebot,
  // AI search engines, and Live Site Audit) receive real HTML & <h1> instead of a spinner.
  if (isPublicPath && (!mounted || !isAuthenticated)) {
    return <ErrorBoundary>{children}</ErrorBoundary>;
  }

  if (!mounted || (!isAuthenticated && !sessionChecked)) {
    // Avoid hydration layout & auth portal flash during OAuth redirect
    return (
      <div className="app-ui min-h-screen flex items-center justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-[#8b5cf6] border-t-transparent animate-spin" />
      </div>
    );
  }

  // User Journey Gate: allow Landing Page, auth routes, and public legal pages when unauthenticated
  if (!isAuthenticated) {
    if (isPublicPath) {
      return <ErrorBoundary>{children}</ErrorBoundary>;
    }
    return <AuthPortal />;
  }

  return (
    <div className="app-ui min-h-screen text-slate-900 dark:text-[#f6f3ff] selection:bg-[#ff2d95] selection:text-[#ffffff] transition-colors duration-200">
      {/* Ambient landing-style backdrop: 3D orbits, grid floor, aurora blobs */}
      <AmbientBackdrop />

      {/* Collapsible Left Rail */}
      <Sidebar />

      {/* Main Content Area */}
      <div
        className={cn(
          "flex flex-col min-h-screen transition-all duration-300 ease-in-out relative z-10",
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        )}
      >
        <TopBar />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <ErrorBoundary>{children}</ErrorBoundary>
        </main>
      </div>

      {/* Global Modals (loaded on demand) */}
      {createModalOpen && <CampaignComposerWizard />}
      {settingsModalOpen && <SettingsModal />}
      {onboardingOpen && <OnboardingWizard />}
    </div>
  );
}

