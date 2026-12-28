import React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { CONTACT_EMAIL } from "@/lib/landing/project-data";

interface LegalPageLayoutProps {
  badge: string;
  title: string;
  lastUpdated: string;
  activePath: "/privacy-policy" | "/terms" | "/data-deletion";
  children: React.ReactNode;
}

export function LegalPageLayout({
  badge,
  title,
  lastUpdated,
  activePath,
  children,
}: LegalPageLayoutProps) {
  const navLinks = [
    { href: "/privacy-policy", label: "Privacy Policy" },
    { href: "/terms", label: "Terms of Service" },
    { href: "/data-deletion", label: "Data Deletion" },
  ];

  return (
    <div className="min-h-screen bg-[#07070c] text-[#f6f3ff] selection:bg-[#ff2d95] selection:text-[#ffffff] relative overflow-hidden">
      {/* Subtle midnight ambient gradients matching LandingPage v7 */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-[#8b5cf6]/20 blur-[130px]" />
        <div className="absolute -right-40 top-20 h-[420px] w-[420px] rounded-full bg-[#ff2d95]/15 blur-[140px]" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#ffffff14] bg-[#07070c]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-sm font-extrabold tracking-tight text-[#ffffff] hover:opacity-90"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#8b5cf6,#ff2d95)] shadow-[0_6px_20px_-6px_rgba(255,45,149,0.8)]">
              <ShieldCheck className="h-4 w-4 text-[#ffffff]" />
            </span>
            <span>OmniBrand OS</span>
          </Link>

          <nav className="hidden sm:flex items-center gap-2 text-xs font-semibold">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-3.5 py-1.5 transition ${
                  activePath === item.href
                    ? "bg-[#ffffff18] text-[#ffffff] border border-[#ffffff24]"
                    : "text-[#a6a3c2] hover:text-[#ffffff] hover:bg-[#ffffff0d]"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#ffffff1f] bg-[#ffffff0a] px-3.5 py-1.5 text-xs font-semibold text-[#e2dff8] hover:bg-[#ffffff14] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Home</span>
            </Link>
            <Link
              href="/signin"
              className="rounded-full bg-[linear-gradient(100deg,#8b5cf6,#ff2d95_55%,#ff8a3d)] px-4 py-1.5 text-xs font-bold text-[#ffffff] shadow-[0_10px_28px_-10px_rgba(255,45,149,0.8)] hover:brightness-110 transition"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="mb-8 space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8b5cf6]/40 bg-[#8b5cf6]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#c4b5fd]">
            {badge}
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[#ffffff]">
            {title}
          </h1>
          <p className="text-xs font-mono text-[#8b88a8]">
            Last updated: {lastUpdated} · Contact: {CONTACT_EMAIL}
          </p>
        </div>

        <article className="rounded-3xl border border-[#ffffff14] bg-[#0c0d16]/90 p-6 sm:p-10 shadow-2xl backdrop-blur-xl space-y-7 text-sm leading-relaxed text-[#c6c3df]">
          {children}
        </article>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#ffffff0d] bg-[#030309]/90 mt-12">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[#7c7996] sm:px-6">
          <p>© 2026 OmniBrand OS. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <Link href="/privacy-policy" className="hover:text-[#ffffff]">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#ffffff]">
              Terms of Service
            </Link>
            <Link href="/data-deletion" className="hover:text-[#ffffff]">
              Data Deletion
            </Link>
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#c8ff3d] hover:underline">
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
