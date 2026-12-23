"use client";

import React, { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppStore } from "@/store";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  Building2,
  Mail,
  Lock,
  User,
  ArrowRight,
  LockKeyhole,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Phone,
  KeyRound,
} from "lucide-react";

export function AuthPortal({ initialMode = "SIGN_UP" }: { initialMode?: "SIGN_IN" | "SIGN_UP" }) {
  const { signUp, login } = useAppStore();
  const pathname = usePathname();
  const router = useRouter();
  const [mode, setMode] = useState<"SIGN_UP" | "SIGN_IN">(initialMode);
  const [authMethod, setAuthMethod] = useState<"EMAIL" | "PHONE">("EMAIL");

  // Form fields
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOtpNotice(null);

    if (mode === "SIGN_UP") {
      if (!name.trim()) {
        setError("Please enter your full name.");
        return;
      }
      if (!companyName.trim()) {
        setError("Please enter your company or organization name.");
        return;
      }
    }
    if (!phone.trim() || phone.replace(/[^\d]/g, "").length < 10) {
      setError("Please enter a valid 10-digit mobile number (with country code, e.g. +91...).");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: phone.trim(),
          mode,
          name: name.trim(),
          companyName: companyName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to send verification OTP.");
        setIsLoading(false);
        return;
      }
      setChallengeToken(data.challengeToken);
      setOtpNotice(
        data.devOtpHint
          ? `OTP sent to ${data.phone} (Dev mode test code: ${data.devOtpHint})`
          : `6-digit verification OTP sent via SMS to ${data.phone}.`
      );
    } catch {
      setError("Network error while sending OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!challengeToken || !otp.trim()) {
      setError("Please enter the 6-digit OTP code.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeToken,
          otp: otp.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.error || "Invalid or expired OTP.");
        setIsLoading(false);
        return;
      }

      if (mode === "SIGN_UP") {
        signUp({
          name: data.user?.name || name.trim(),
          email: data.user?.email || phone.trim(),
          companyName: companyName.trim() || "My Company",
        });
      } else {
        login({
          email: data.user?.email || phone.trim(),
          name: data.user?.name || "User",
        });
      }
      useAppStore.getState().fetchTenancyData();
    } catch {
      setError("Network error while verifying OTP. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "SIGN_UP") {
      if (!name.trim()) {
        setError("Please enter your name.");
        return;
      }
      if (!email.trim() || !email.includes("@")) {
        setError("Please enter a valid work email address.");
        return;
      }
      if (!companyName.trim()) {
        setError("Please enter your company or organization name.");
        return;
      }
      if (!password || password.length < 6) {
        setError("Password must be at least 6 characters long.");
        return;
      }

      setIsLoading(true);
      try {
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
            companyName: companyName.trim(),
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to create account.");
        }

        // Direct instant entry into workspace
        signUp({
          name: data.user?.name || name.trim(),
          email: data.user?.email || email.trim(),
          companyName: data.user?.companyName || companyName.trim(),
        });
      } catch (err: any) {
        setError(err.message || "An unexpected error occurred during signup.");
      } finally {
        setIsLoading(false);
      }
    } else {
      if (!email.trim() || !email.includes("@")) {
        setError("Please enter your email address to sign in.");
        return;
      }
      if (!password) {
        setError("Please enter your password.");
        return;
      }

      setIsLoading(true);
      try {
        const res = await fetch("/api/auth/signin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Invalid login credentials.");
        }

        // Direct instant login
        login({
          email: data.user?.email || email.trim(),
          name: data.user?.name || email.split("@")[0],
        });
      } catch (err: any) {
        setError(err.message || "Sign in failed. Check your email and password.");
      } finally {
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="app-ui min-h-screen text-slate-900 dark:text-[#f6f3ff] flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 relative selection:bg-[#ff2d95] selection:text-[#ffffff]">
      {/* Ambient landing-style backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <div className="lp-grid absolute inset-0 opacity-0 dark:opacity-50" />
        <div className="lp-blob absolute -left-32 -top-32 h-[420px] w-[420px] rounded-full bg-[#8b5cf6]/15 dark:bg-[#8b5cf6]/30 blur-[120px]" />
        <div className="lp-blob lp-blob-slow absolute -right-32 bottom-0 h-[420px] w-[420px] rounded-full bg-[#ff2d95]/10 dark:bg-[#ff2d95]/25 blur-[130px]" />
      </div>

      <div className="w-full max-w-md relative z-10 space-y-6">
        {/* Brand OS Logo Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-[linear-gradient(135deg,#8b5cf6,#ff2d95_55%,#ffb84d)] p-0.5 shadow-[0_14px_36px_-10px_rgba(255,45,149,0.85)] mb-2">
            <div className="h-full w-full rounded-[14px] bg-white dark:bg-[#0b0a1c] flex items-center justify-center">
              <ShieldCheck className="h-7 w-7 text-[#7c3aed] dark:text-[#c4b5fd]" />
            </div>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-[#f6f3ff]">
            OmniBrand <span className="bg-[linear-gradient(100deg,#8b5cf6,#ff2d95)] bg-clip-text text-transparent">OS</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#a6a3c2]">
            Enterprise Autonomous Marketing & Customer Engagement
          </p>
        </div>

        {/* Auth Card */}
        <div className="glass-card rounded-3xl border border-slate-200 dark:border-[#ffffff14] bg-white dark:bg-slate-900/70 p-6 sm:p-8 shadow-xl shadow-slate-200/50 dark:shadow-2xl backdrop-blur-xl space-y-6">
          {/* Sign Up / Sign In Mode Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-white/5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode("SIGN_UP");
                setError(null);
                setChallengeToken(null);
                setOtpNotice(null);
                if (pathname === "/signin") router.replace("/sign-up");
              }}
              className={`py-2 rounded-lg transition-all text-center ${
                mode === "SIGN_UP"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm font-bold"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              Sign Up (New Company)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("SIGN_IN");
                setError(null);
                setChallengeToken(null);
                setOtpNotice(null);
                if (pathname === "/sign-up") router.replace("/signin");
              }}
              className={`py-2 rounded-lg transition-all text-center ${
                mode === "SIGN_IN"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm font-bold"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              Sign In
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium flex items-start gap-2 animate-in fade-in">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Direct Google OAuth Sign Up / Sign In */}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              window.location.href = "/api/auth/google";
            }}
            className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 shadow-xs transition-all cursor-pointer disabled:opacity-60"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
            <span className="shrink mx-3 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              or continue with
            </span>
            <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
          </div>

          {/* Auth Method Selector: Email vs Phone (SMS OTP) */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-950/80 border border-slate-200 dark:border-white/5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setAuthMethod("EMAIL");
                setError(null);
                setOtpNotice(null);
              }}
              className={`py-1.5 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                authMethod === "EMAIL"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-bold"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Email</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMethod("PHONE");
                setError(null);
                setOtpNotice(null);
              }}
              className={`py-1.5 px-3 rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                authMethod === "PHONE"
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-bold"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Phone (SMS OTP)</span>
            </button>
          </div>

          {authMethod === "PHONE" ? (
            <form onSubmit={challengeToken ? handleVerifyOtp : handleSendOtp} className="space-y-4">
              {otpNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{otpNotice}</span>
                </div>
              )}

              {mode === "SIGN_UP" && !challengeToken && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Your Full Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        placeholder="e.g. Elena Rostova"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={isLoading}
                        className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600 transition-colors disabled:opacity-60"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Company / Organization Name
                    </label>
                    <div className="relative">
                      <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        placeholder="e.g. Aivon Global Brands"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        disabled={isLoading}
                        className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600 transition-colors disabled:opacity-60"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mobile Number (with Country Code)
                </label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={isLoading || Boolean(challengeToken)}
                    className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600 transition-colors disabled:opacity-60"
                  />
                </div>
              </div>

              {challengeToken && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      6-Digit SMS OTP
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setChallengeToken(null);
                        setOtp("");
                        setOtpNotice(null);
                        setError(null);
                      }}
                      className="text-[11px] text-blue-600 hover:underline cursor-pointer"
                    >
                      Change number
                    </button>
                  </div>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      placeholder="Enter 6-digit OTP"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      disabled={isLoading}
                      className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-xs sm:text-sm tracking-widest font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600 transition-colors disabled:opacity-60"
                    />
                  </div>
                </div>
              )}

              <Button
                type="submit"
                variant="brand"
                disabled={isLoading}
                className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 !text-white font-bold py-3 px-4 rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 mt-3 disabled:opacity-60 disabled:cursor-not-allowed select-none cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin !text-white" />
                    <span className="!text-white font-bold text-sm">
                      {challengeToken ? "Verifying OTP..." : "Sending SMS OTP..."}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="!text-white font-bold text-sm">
                      {challengeToken
                        ? mode === "SIGN_UP"
                          ? "Verify OTP & Create Account"
                          : "Verify OTP & Sign In"
                        : "Send Verification OTP"}
                    </span>
                    <ArrowRight className="h-4 w-4 !text-white stroke-[2.5]" />
                  </>
                )}
              </Button>
            </form>
          ) : (
          /* Email Form */
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "SIGN_UP" && (
              <>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Your Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Elena Rostova"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={isLoading}
                      className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600 transition-colors disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Company / Organization Name
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Aivon Global Brands"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      disabled={isLoading}
                      className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600 transition-colors disabled:opacity-60"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Work Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  placeholder="elena@aivon.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoading}
                  className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600 transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password
                </label>
                {mode === "SIGN_IN" && (
                  <span className="text-[11px] text-blue-600 hover:underline cursor-pointer">
                    Forgot password?
                  </span>
                )}
              </div>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  className="w-full rounded-xl border border-slate-300 dark:border-white/10 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-600 transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            <Button
              type="submit"
              variant="brand"
              disabled={isLoading}
              className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 !text-white font-bold py-3 px-4 rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 mt-3 disabled:opacity-60 disabled:cursor-not-allowed select-none cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin !text-white" />
                  <span className="!text-white font-bold text-sm">Authenticating...</span>
                </>
              ) : (
                <>
                  <span className="!text-white font-bold text-sm">
                    {mode === "SIGN_UP" ? "Create Account & Continue" : "Sign In to Workspace"}
                  </span>
                  <ArrowRight className="h-4 w-4 !text-white stroke-[2.5]" />
                </>
              )}
            </Button>
          </form>
          )}
        </div>

        {/* Enterprise Security Badges Footer */}
        <div className="flex items-center justify-center gap-4 text-[11px] text-slate-500 dark:text-slate-400 font-medium flex-wrap">
          <div className="flex items-center gap-1.5">
            <LockKeyhole className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Supabase Auth & RLS</span>
          </div>
          <span>•</span>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Encrypted Session Cookies</span>
          </div>
          <span>•</span>
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>PostgreSQL Protected</span>
          </div>
        </div>
      </div>
    </div>
  );
}
