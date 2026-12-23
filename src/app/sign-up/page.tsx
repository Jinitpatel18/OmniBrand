"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthPortal } from "@/components/auth/AuthPortal";
import { useAppStore } from "@/store";

export default function SignUpPage() {
  const { isAuthenticated } = useAppStore();
  const router = useRouter();

  useEffect(() => {
    if (isAuthenticated) {
      router.replace("/");
    }
  }, [isAuthenticated, router]);

  return (
    <div className="relative">
      <Link
        href="/"
        className="fixed left-4 top-4 z-50 rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-slate-700 shadow-md ring-1 ring-slate-200 backdrop-blur transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
      >
        ← Back to Home
      </Link>
      <AuthPortal initialMode="SIGN_UP" />
    </div>
  );
}
