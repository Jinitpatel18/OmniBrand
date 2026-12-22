import { NextRequest, NextResponse } from "next/server";
import { resolveRequestContext, TenantContextError } from "@/lib/context/request-context";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "@/lib/crypto/kms-encryption";
import { graphFetch } from "@/lib/meta/graph-client";
import { forbiddenResponse, serverErrorResponse, unauthorizedResponse } from "@/lib/http/problem-details";
import { UnauthorizedError, ForbiddenError } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export interface LiveMetaFeedItem {
  id: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  pageName: string;
  caption: string;
  mediaUrl: string;
  publishedAt: string;
  postUrl: string;
  likes: number;
  comments: number;
  shares: number;
  impressions: number;
}

/**
 * GET /api/meta/feed
 * Fetches real published posts + live engagement metrics (likes, comments, shares,
 * permalink_url) directly from connected Meta Facebook Pages & Instagram accounts.
 */
export async function GET(req: NextRequest) {
  const instance = "/api/meta/feed";
  try {
    const context = await resolveRequestContext(req);
    const supabaseAdmin = createAdminClient();

    const { data: accounts, error } = await supabaseAdmin
      .from("social_accounts")
      .select("id, platform, external_account_id, page_id, page_name, username, access_token_encrypted, status")
      .eq("workspace_id", context.workspaceId)
      .eq("provider", "META")
      .eq("status", "CONNECTED");

    if (error) {
      return serverErrorResponse(`Failed to load connected Meta accounts: ${error.message}`, instance);
    }

    const posts: LiveMetaFeedItem[] = [];
    const errors: string[] = [];

    for (const acc of accounts || []) {
      let accessToken = "";
      try {
        accessToken = decryptSecret(acc.access_token_encrypted).plaintext;
      } catch {
        errors.push(`Could not decrypt token for ${acc.platform}`);
        continue;
      }

      if (acc.platform === "FACEBOOK") {
        const pageId = acc.page_id || acc.external_account_id;
        try {
          let data: { data?: any[] };
          try {
            // reactions.summary(true) & shares only require pages_read_engagement
            data = await graphFetch<{ data?: any[] }>(
              `/${pageId}/posts?fields=id,message,permalink_url,full_picture,created_time,reactions.summary(true),shares&limit=15`,
              { accessToken }
            );
          } catch (engErr: any) {
            errors.push(`Facebook engagement fields fallback: ${engErr?.message || "restricted"}`);
            data = await graphFetch<{ data?: any[] }>(
              `/${pageId}/posts?fields=id,message,permalink_url,full_picture,created_time&limit=15`,
              { accessToken }
            );
          }

          // Optional: fetch comment counts if pages_read_user_content is granted
          const commentCounts: Record<string, number> = {};
          try {
            const cData = await graphFetch<{ data?: any[] }>(
              `/${pageId}/posts?fields=id,comments.summary(true)&limit=15`,
              { accessToken }
            );
            for (const c of cData.data || []) {
              commentCounts[c.id] = Number(c.comments?.summary?.total_count ?? 0);
            }
          } catch {
            // pages_read_user_content not yet granted — reactions & shares still work
          }

          for (const p of data.data || []) {
            let impressions = 0;
            try {
              const ins = await graphFetch<{ data?: Array<{ values?: Array<{ value?: number }> }> }>(
                `/${p.id}/insights?metric=post_media_view`,
                { accessToken }
              );
              impressions = Number(ins.data?.[0]?.values?.[0]?.value ?? 0);
            } catch {
              try {
                const ins2 = await graphFetch<{ data?: Array<{ values?: Array<{ value?: number }> }> }>(
                  `/${p.id}/insights?metric=post_impressions_unique`,
                  { accessToken }
                );
                impressions = Number(ins2.data?.[0]?.values?.[0]?.value ?? 0);
              } catch {
                // read_insights not granted or post too recent
              }
            }
            posts.push({
              id: `meta-fb-${p.id}`,
              platform: "FACEBOOK",
              pageName: acc.page_name || "Facebook Page",
              caption: p.message || "(Photo / Media Post)",
              mediaUrl: p.full_picture || "",
              publishedAt: p.created_time || new Date().toISOString(),
              postUrl: p.permalink_url || `https://www.facebook.com/${p.id}`,
              likes: Number(p.reactions?.summary?.total_count ?? p.likes?.summary?.total_count ?? 0),
              comments: commentCounts[p.id] ?? 0,
              shares: Number(p.shares?.count ?? 0),
              impressions,
            });
          }
        } catch (err: any) {
          errors.push(`Facebook (${acc.page_name || pageId}): ${err?.message || "Failed to fetch posts"}`);
        }
      } else if (acc.platform === "INSTAGRAM") {
        const igUserId = acc.external_account_id;
        try {
          const data = await graphFetch<{ data?: any[] }>(
            `/${igUserId}/media?fields=id,caption,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=15`,
            { accessToken }
          );
          for (const m of data.data || []) {
            let impressions = 0;
            try {
              const ins = await graphFetch<{ data?: Array<{ values?: Array<{ value?: number }> }> }>(
                `/${m.id}/insights?metric=views,reach`,
                { accessToken }
              );
              impressions = Number(ins.data?.[0]?.values?.[0]?.value ?? ins.data?.[1]?.values?.[0]?.value ?? 0);
            } catch {
              try {
                const ins2 = await graphFetch<{ data?: Array<{ values?: Array<{ value?: number }> }> }>(
                  `/${m.id}/insights?metric=impressions,reach`,
                  { accessToken }
                );
                impressions = Number(ins2.data?.[0]?.values?.[0]?.value ?? ins2.data?.[1]?.values?.[0]?.value ?? 0);
              } catch {
                // insights unavailable for this media
              }
            }
            posts.push({
              id: `meta-ig-${m.id}`,
              platform: "INSTAGRAM",
              pageName: acc.username ? `@${String(acc.username).replace(/^@/, "")}` : acc.page_name || "Instagram",
              caption: m.caption || "(Instagram Media)",
              mediaUrl: m.media_url || m.thumbnail_url || "",
              publishedAt: m.timestamp || new Date().toISOString(),
              postUrl: m.permalink || "https://www.instagram.com",
              likes: Number(m.like_count ?? 0),
              comments: Number(m.comments_count ?? 0),
              shares: 0,
              impressions,
            });
          }
        } catch (err: any) {
          errors.push(`Instagram (${acc.username || igUserId}): ${err?.message || "Failed to fetch media"}`);
        }
      }
    }

    posts.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    return NextResponse.json({
      success: true,
      posts,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err: any) {
    if (err instanceof UnauthorizedError || err?.statusCode === 401) {
      return unauthorizedResponse(err.message, instance);
    }
    if (err instanceof ForbiddenError || err instanceof TenantContextError || err?.statusCode === 403) {
      return forbiddenResponse(err.message, instance);
    }
    return serverErrorResponse(err?.message || "Failed to fetch live Meta feed", instance);
  }
}
