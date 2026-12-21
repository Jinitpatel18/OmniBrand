import { NextRequest, NextResponse } from "next/server";
import { googleOAuth } from "@/lib/auth/oauth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { url, state, codeVerifier } = googleOAuth.createAuthorizationUrl();

  // If OAUTH_REDIRECT_URI is not explicitly overridden, match current request origin
  const redirectUrl = new URL(url);
  if (!process.env.OAUTH_REDIRECT_URI) {
    redirectUrl.searchParams.set("redirect_uri", `${req.nextUrl.origin}/api/auth/callback`);
  }

  const res = NextResponse.redirect(redirectUrl.toString());
  const isProd = process.env.NODE_ENV === "production";

  res.cookies.set("oauth_state", state, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  res.cookies.set("oauth_code_verifier", codeVerifier, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  return res;
}
