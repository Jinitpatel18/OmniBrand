import { SiteAuditIssueItem, AuditSeverity, ContentOptimizationItem } from "@/types/seo";

export interface CoreWebVitalsSummary {
  performanceScore: number | null;
  lcpMs: number | null;
  cls: number | null;
  fcpMs: number | null;
  source: "PAGESPEED_API" | "HTML_TIMING_FALLBACK";
  ttfbMs: number;
}

export interface LiveSiteAuditResult {
  url: string;
  finalUrl: string;
  httpStatus: number;
  auditedAt: string;
  healthScore: number;
  issues: SiteAuditIssueItem[];
  coreWebVitals: CoreWebVitalsSummary;
  signals: {
    title: string;
    titleLength: number;
    metaDescription: string;
    metaDescriptionLength: number;
    h1Count: number;
    canonicalUrl: string | null;
    hasViewport: boolean;
    hasOgImage: boolean;
    hasRobotsTxt: boolean;
    hasSitemapXml: boolean;
    hasLlmsTxt: boolean;
    jsonLdTypes: string[];
    imagesTotal: number;
    imagesMissingAlt: number;
    wordCount: number;
  };
}

export interface LiveGeoAuditResult {
  url: string;
  auditedAt: string;
  readinessScore: number;
  authoritativeCitationsCount: number;
  aiCrawlers: Array<{
    bot: string;
    engine: string;
    allowed: boolean;
    rule: string;
  }>;
  engineBreakdown: Array<{
    engine: string;
    score: number;
    status: "EXCELLENT" | "GOOD" | "NEEDS_WORK";
  }>;
  entityConsistency: Array<{
    entity: string;
    status: "VERIFIED" | "WARNING" | "MISSING";
    notes: string;
  }>;
  faqSchemaSuggestions: Array<{
    question: string;
    answer: string;
    targetUrl: string;
  }>;
  generatedLlmsTxt: string;
  detectedSchemas: string[];
}

const PRIVATE_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|0\.0\.0\.0|::1|\[::1\])$/i;

export function normalizePublicUrl(rawUrl: string): URL {
  let trimmed = (rawUrl || "").trim();
  if (!trimmed) {
    throw new Error("Please enter a valid website URL (e.g. https://example.com).");
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  if (PRIVATE_HOST_RE.test(parsed.hostname) || parsed.hostname.endsWith(".local")) {
    throw new Error("Private/localhost URLs cannot be crawled by the live auditor.");
  }
  return parsed;
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 10000
): Promise<{ ok: boolean; status: number; text: string; finalUrl: string; elapsedMs: number }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "OmniBrandBot/1.0 (+https://omnibrand-ten.vercel.app; SEO-GEO-Audit)",
        Accept: "text/html,application/xhtml+xml,text/plain,application/xml;q=0.9,*/*;q=0.8",
      },
      cache: "no-store",
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      text,
      finalUrl: res.url || url,
      elapsedMs: Date.now() - start,
    };
  } finally {
    clearTimeout(timer);
  }
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string {
  const re1 = new RegExp(
    `<meta[^>]*${attrName}=["']${attrValue}["'][^>]*content=["']([^"']*)["'][^>]*>`,
    "i"
  );
  const re2 = new RegExp(
    `<meta[^>]*content=["']([^"']*)["'][^>]*${attrName}=["']${attrValue}["'][^>]*>`,
    "i"
  );
  const match = re1.exec(html) || re2.exec(html);
  return match?.[1]?.trim() || "";
}

function parseJsonLdTypes(html: string): string[] {
  const types = new Set<string>();
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const visit = (node: any) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) {
          node.forEach(visit);
          return;
        }
        if (typeof node["@type"] === "string") types.add(node["@type"]);
        if (Array.isArray(node["@type"])) {
          node["@type"].forEach((t: any) => typeof t === "string" && types.add(t));
        }
        if (Array.isArray(node["@graph"])) visit(node["@graph"]);
      };
      visit(parsed);
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return Array.from(types);
}

function isHtmlFallback(text: string): boolean {
  const t = (text || "").trimStart().toLowerCase();
  return (
    t.startsWith("<!doctype") ||
    t.startsWith("<html") ||
    t.startsWith("<head") ||
    t.includes("<div id=\"root\"") ||
    t.includes("<div id=\"__next\"")
  );
}

function checkBotAllowed(robotsTxt: string, botName: string): { allowed: boolean; rule: string } {
  if (!robotsTxt.trim()) {
    return { allowed: true, rule: "No robots.txt restrictions (default allow)" };
  }
  const lines = robotsTxt.split(/\r?\n/).map((l) => l.trim());
  let currentAgents: string[] = [];
  let botRule: string | null = null;
  let wildcardDisallowAll = false;

  for (const line of lines) {
    if (!line || line.startsWith("#")) continue;
    const uaMatch = /^User-agent:\s*(.+)$/i.exec(line);
    if (uaMatch) {
      currentAgents = [uaMatch[1].trim()];
      continue;
    }
    const disMatch = /^Disallow:\s*(.*)$/i.exec(line);
    if (disMatch) {
      const path = disMatch[1].trim();
      const matchesBot = currentAgents.some(
        (ua) => ua.toLowerCase() === botName.toLowerCase()
      );
      if (matchesBot && path === "/") {
        botRule = `Disallow: / for ${botName}`;
      }
      if (currentAgents.includes("*") && path === "/") {
        wildcardDisallowAll = true;
      }
    }
  }

  if (botRule) return { allowed: false, rule: botRule };
  if (wildcardDisallowAll) return { allowed: false, rule: "Disallow: / for *" };
  return { allowed: true, rule: "Allowed by robots.txt" };
}

async function fetchPageSpeedSummary(
  targetUrl: string,
  ttfbMs: number
): Promise<CoreWebVitalsSummary> {
  const apiKey = process.env.GOOGLE_PAGESPEED_API_KEY || process.env.GOOGLE_API_KEY || "";
  const qs = new URLSearchParams({
    url: targetUrl,
    strategy: "mobile",
    category: "performance",
  });
  if (apiKey) qs.set("key", apiKey);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(
      `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${qs.toString()}`,
      { signal: controller.signal, cache: "no-store" }
    );
    clearTimeout(timer);
    if (!res.ok) {
      return {
        performanceScore: null,
        lcpMs: null,
        cls: null,
        fcpMs: null,
        source: "HTML_TIMING_FALLBACK",
        ttfbMs,
      };
    }
    const data: any = await res.json();
    const audits = data?.lighthouseResult?.audits || {};
    const perfRaw = data?.lighthouseResult?.categories?.performance?.score;
    return {
      performanceScore: typeof perfRaw === "number" ? Math.round(perfRaw * 100) : null,
      lcpMs: typeof audits["largest-contentful-paint"]?.numericValue === "number"
        ? Math.round(audits["largest-contentful-paint"].numericValue)
        : null,
      cls: typeof audits["cumulative-layout-shift"]?.numericValue === "number"
        ? Number(audits["cumulative-layout-shift"].numericValue.toFixed(3))
        : null,
      fcpMs: typeof audits["first-contentful-paint"]?.numericValue === "number"
        ? Math.round(audits["first-contentful-paint"].numericValue)
        : null,
      source: "PAGESPEED_API",
      ttfbMs,
    };
  } catch {
    return {
      performanceScore: null,
      lcpMs: null,
      cls: null,
      fcpMs: null,
      source: "HTML_TIMING_FALLBACK",
      ttfbMs,
    };
  }
}

export async function runLiveSiteAudit(rawUrl: string): Promise<LiveSiteAuditResult> {
  const parsed = normalizePublicUrl(rawUrl);
  const origin = parsed.origin;

  const [pageRes, robotsRes, sitemapRes, llmsRes] = await Promise.all([
    fetchWithTimeout(parsed.toString(), 12000),
    fetchWithTimeout(`${origin}/robots.txt`, 6000).catch(() => ({
      ok: false,
      status: 0,
      text: "",
      finalUrl: `${origin}/robots.txt`,
      elapsedMs: 0,
    })),
    fetchWithTimeout(`${origin}/sitemap.xml`, 6000).catch(() => ({
      ok: false,
      status: 0,
      text: "",
      finalUrl: `${origin}/sitemap.xml`,
      elapsedMs: 0,
    })),
    fetchWithTimeout(`${origin}/llms.txt`, 6000).catch(() => ({
      ok: false,
      status: 0,
      text: "",
      finalUrl: `${origin}/llms.txt`,
      elapsedMs: 0,
    })),
  ]);

  const coreWebVitals = await fetchPageSpeedSummary(pageRes.finalUrl, pageRes.elapsedMs);
  const html = pageRes.text || "";

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = (titleMatch?.[1] || "").replace(/\s+/g, " ").trim();
  const metaDescription = extractMetaContent(html, "name", "description");
  const h1Matches = html.match(/<h1[\s>]/gi) || [];
  const canonicalMatch =
    /<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/i.exec(html) ||
    /<link[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["'][^>]*>/i.exec(html);
  const canonicalUrl = canonicalMatch?.[1]?.trim() || null;
  const hasViewport = /<meta[^>]*name=["']viewport["'][^>]*>/i.test(html);
  const ogImage = extractMetaContent(html, "property", "og:image");
  const jsonLdTypes = parseJsonLdTypes(html);

  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  let imagesMissingAlt = 0;
  for (const tag of imgTags) {
    const altMatch = /\balt=["']([^"']*)["']/i.exec(tag);
    if (!altMatch || !altMatch[1].trim()) imagesMissingAlt += 1;
  }

  const plainText = stripTags(html);
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;

  const hasRobotsTxt =
    robotsRes.ok && robotsRes.text.trim().length > 0 && !isHtmlFallback(robotsRes.text);
  const hasSitemapXml =
    sitemapRes.ok &&
    (sitemapRes.text.includes("<urlset") || sitemapRes.text.includes("<sitemapindex"));
  const hasLlmsTxt =
    llmsRes.ok && llmsRes.text.trim().length > 20 && !isHtmlFallback(llmsRes.text);

  const issues: SiteAuditIssueItem[] = [];
  let deductions = 0;

  const addIssue = (
    id: string,
    severity: AuditSeverity,
    category: SiteAuditIssueItem["category"],
    issueTitle: string,
    description: string,
    recommendation: string,
    impactScore: number,
    penalty: number
  ) => {
    deductions += penalty;
    issues.push({
      id,
      severity,
      category,
      title: issueTitle,
      affectedUrlCount: 1,
      impactScore,
      description,
      recommendation,
      hasTask: false,
    });
  };

  if (!pageRes.ok || pageRes.status >= 400) {
    addIssue(
      "http-status",
      "CRITICAL",
      "INDEXATION",
      `Homepage returned HTTP ${pageRes.status}`,
      `The target URL ${pageRes.finalUrl} responded with HTTP ${pageRes.status}. Search crawlers cannot index non-200 pages.`,
      "Fix server routing/origin response so the canonical URL returns HTTP 200 OK.",
      98,
      30
    );
  }

  if (!title) {
    addIssue(
      "missing-title",
      "CRITICAL",
      "META",
      "Missing <title> tag",
      "No <title> element was found in the HTML <head>. Search engines rely on <title> as the primary ranking and SERP headline signal.",
      "Add a unique, keyword-rich <title> between 45 and 60 characters.",
      95,
      15
    );
  } else if (title.length < 25 || title.length > 65) {
    addIssue(
      "title-length",
      "LOW",
      "META",
      `Suboptimal <title> length (${title.length} chars)`,
      `Current title "${title.slice(0, 70)}" is ${title.length} characters. Ideal SERP display is 30–60 characters.`,
      "Adjust the <title> tag to 30–60 characters to prevent SERP truncation.",
      40,
      4
    );
  }

  if (!metaDescription) {
    addIssue(
      "missing-meta-desc",
      "HIGH",
      "META",
      "Missing meta description",
      "No <meta name=\"description\"> tag was detected. Google may synthesize an unpredictable snippet from page text.",
      "Add a compelling 120–160 character <meta name=\"description\"> summarizing the page value proposition.",
      80,
      10
    );
  } else if (metaDescription.length < 70 || metaDescription.length > 165) {
    addIssue(
      "meta-desc-length",
      "LOW",
      "META",
      `Meta description length (${metaDescription.length} chars)`,
      `Detected meta description is ${metaDescription.length} characters; recommended range is 120–160 characters.`,
      "Tighten or expand the meta description to 120–160 characters for maximum SERP CTR.",
      35,
      3
    );
  }

  if (h1Matches.length === 0) {
    addIssue(
      "missing-h1",
      "HIGH",
      "META",
      "Missing primary <h1> heading",
      "No <h1> tag found on the page. Headings establish topical hierarchy for both Googlebot and LLM extractors.",
      "Add exactly one descriptive <h1> heading near the top of the page matching user search intent.",
      78,
      10
    );
  } else if (h1Matches.length > 1) {
    addIssue(
      "multiple-h1",
      "MEDIUM",
      "META",
      `Multiple <h1> tags detected (${h1Matches.length})`,
      `Found ${h1Matches.length} <h1> elements. Best practice is a single primary <h1> followed by <h2>/<h3> subheadings.`,
      "Keep one primary <h1> and demote secondary section headers to <h2>.",
      52,
      5
    );
  }

  if (!canonicalUrl) {
    addIssue(
      "missing-canonical",
      "MEDIUM",
      "INDEXATION",
      "Missing <link rel=\"canonical\"> tag",
      "No canonical link tag found. Duplicate query parameters (?utm_source=...) can split link equity.",
      `Add <link rel="canonical" href="${pageRes.finalUrl}" /> inside <head>.`,
      68,
      7
    );
  }

  if (!hasViewport) {
    addIssue(
      "missing-viewport",
      "CRITICAL",
      "PERFORMANCE",
      "Missing responsive viewport meta tag",
      "No <meta name=\"viewport\"> tag found. Mobile-first indexing requires a responsive viewport declaration.",
      "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />.",
      92,
      12
    );
  }

  if (!ogImage) {
    addIssue(
      "missing-og-image",
      "MEDIUM",
      "META",
      "Missing OpenGraph og:image tag",
      "No og:image meta tag detected. Social shares on LinkedIn, Facebook, X, and WhatsApp will lack rich preview cards.",
      "Add <meta property=\"og:image\" content=\"https://.../og-banner.jpg\" /> (1200×630 recommended).",
      58,
      5
    );
  }

  if (!hasRobotsTxt) {
    addIssue(
      "missing-robots",
      "HIGH",
      "CRAWL",
      "robots.txt missing or unreachable",
      `${origin}/robots.txt returned HTTP ${robotsRes.status || "timeout"}. Search and AI crawlers expect explicit crawl directives.`,
      "Publish a valid /robots.txt referencing your XML sitemap.",
      75,
      8
    );
  }

  if (!hasSitemapXml) {
    addIssue(
      "missing-sitemap",
      "HIGH",
      "SITEMAP",
      "sitemap.xml missing or invalid",
      `${origin}/sitemap.xml was not found or did not contain a valid <urlset>/<sitemapindex>.`,
      "Generate and serve an XML sitemap at /sitemap.xml and submit it in Google Search Console.",
      76,
      8
    );
  }

  if (jsonLdTypes.length === 0) {
    addIssue(
      "missing-schema",
      "MEDIUM",
      "INDEXATION",
      "No JSON-LD Schema.org markup detected",
      "Zero <script type=\"application/ld+json\"> blocks found. Rich snippets and AI Answer Engines rely heavily on Schema.org entities.",
      "Inject Organization, WebSite, and FAQPage JSON-LD markup into the page <head>.",
      72,
      8
    );
  }

  if (imagesMissingAlt > 0) {
    addIssue(
      "images-missing-alt",
      "MEDIUM",
      "LINKS",
      `${imagesMissingAlt} image(s) missing alt attributes`,
      `Out of ${imgTags.length} <img> elements, ${imagesMissingAlt} lack descriptive alt text.`,
      "Add concise, descriptive alt attributes to all content images for accessibility and Google Image search.",
      55,
      5
    );
  }

  if (!hasLlmsTxt) {
    addIssue(
      "missing-llms-txt",
      "LOW",
      "CRAWL",
      "Missing /llms.txt for AI Answer Engines",
      `${origin}/llms.txt was not found. Generative engines use llms.txt to discover canonical brand facts and documentation.`,
      "Publish /llms.txt at your domain root using the generator in the GEO / AEO tab.",
      48,
      4
    );
  }

  if (coreWebVitals.performanceScore !== null && coreWebVitals.performanceScore < 70) {
    addIssue(
      "cwv-performance",
      "HIGH",
      "PERFORMANCE",
      `Mobile PageSpeed score is ${coreWebVitals.performanceScore}/100`,
      `Google PageSpeed Insights reported Performance ${coreWebVitals.performanceScore}/100 (LCP: ${coreWebVitals.lcpMs ?? "N/A"}ms, CLS: ${coreWebVitals.cls ?? "N/A"}).`,
      "Optimize hero image compression (WebP/AVIF), defer non-critical JS, and reduce TTFB.",
      88,
      10
    );
  } else if (pageRes.elapsedMs > 1800) {
    addIssue(
      "slow-ttfb",
      "MEDIUM",
      "PERFORMANCE",
      `Slow server TTFB (${pageRes.elapsedMs}ms)`,
      `Initial HTML response took ${pageRes.elapsedMs}ms. Target TTFB under 600ms for optimal crawl budget.`,
      "Enable CDN edge caching and compress server responses.",
      65,
      6
    );
  }

  const healthScore = Math.max(15, Math.min(100, 100 - deductions));

  return {
    url: rawUrl,
    finalUrl: pageRes.finalUrl,
    httpStatus: pageRes.status,
    auditedAt: new Date().toISOString(),
    healthScore,
    issues,
    coreWebVitals,
    signals: {
      title,
      titleLength: title.length,
      metaDescription,
      metaDescriptionLength: metaDescription.length,
      h1Count: h1Matches.length,
      canonicalUrl,
      hasViewport,
      hasOgImage: Boolean(ogImage),
      hasRobotsTxt,
      hasSitemapXml,
      hasLlmsTxt,
      jsonLdTypes,
      imagesTotal: imgTags.length,
      imagesMissingAlt,
      wordCount,
    },
  };
}

async function generateGeoArtifactsWithGemini(args: {
  brandName: string;
  url: string;
  title: string;
  metaDescription: string;
  industry?: string;
}): Promise<{
  faqs: Array<{ question: string; answer: string; targetUrl: string }>;
  llmsTxt: string;
} | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  try {
    const prompt = `You are a Principal GEO (Generative Engine Optimization) & Schema.org architect.
Brand: ${args.brandName}
Website: ${args.url}
Page Title: ${args.title}
Meta Description: ${args.metaDescription}
Industry: ${args.industry || "Digital Business / SaaS"}

Return STRICT JSON only (no markdown fences) with this exact shape:
{
  "faqs": [
    { "question": "...", "answer": "...", "targetUrl": "${args.url}" },
    { "question": "...", "answer": "...", "targetUrl": "${args.url}" },
    { "question": "...", "answer": "...", "targetUrl": "${args.url}" }
  ],
  "llmsTxt": "# ${args.brandName}\\n> ...\\n\\n## Key Offerings\\n- ...\\n\\n## Canonical Links\\n- Website: ${args.url}"
}`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 1200 },
        }),
      }
    );
    if (!res.ok) return null;
    const data: any = await res.json();
    const rawText: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const jsonText = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(jsonText);
    if (Array.isArray(parsed?.faqs) && typeof parsed?.llmsTxt === "string") {
      return {
        faqs: parsed.faqs.slice(0, 4),
        llmsTxt: parsed.llmsTxt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function runLiveGeoAudit(args: {
  url: string;
  brandName?: string;
  industry?: string;
}): Promise<LiveGeoAuditResult> {
  const parsed = normalizePublicUrl(args.url);
  const origin = parsed.origin;
  const brandName = args.brandName?.trim() || parsed.hostname.replace(/^www\./, "");

  const [pageRes, robotsRes, llmsRes] = await Promise.all([
    fetchWithTimeout(parsed.toString(), 12000),
    fetchWithTimeout(`${origin}/robots.txt`, 6000).catch(() => ({
      ok: false,
      status: 0,
      text: "",
      finalUrl: `${origin}/robots.txt`,
      elapsedMs: 0,
    })),
    fetchWithTimeout(`${origin}/llms.txt`, 6000).catch(() => ({
      ok: false,
      status: 0,
      text: "",
      finalUrl: `${origin}/llms.txt`,
      elapsedMs: 0,
    })),
  ]);

  const html = pageRes.text || "";
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = (titleMatch?.[1] || "").replace(/\s+/g, " ").trim();
  const metaDescription = extractMetaContent(html, "name", "description");
  const detectedSchemas = parseJsonLdTypes(html);
  const hasLlmsTxt =
    llmsRes.ok && llmsRes.text.trim().length > 20 && !isHtmlFallback(llmsRes.text);
  const robotsTxt =
    robotsRes.ok && !isHtmlFallback(robotsRes.text) ? robotsRes.text : "";

  const bots = [
    { bot: "GPTBot", engine: "ChatGPT Search" },
    { bot: "OAI-SearchBot", engine: "OpenAI Search" },
    { bot: "PerplexityBot", engine: "Perplexity AI" },
    { bot: "Google-Extended", engine: "Google AI Overviews" },
    { bot: "ClaudeBot", engine: "Anthropic Claude" },
  ];

  const aiCrawlers = bots.map((b) => {
    const check = checkBotAllowed(robotsTxt, b.bot);
    return { ...b, ...check };
  });

  const allowedCount = aiCrawlers.filter((c) => c.allowed).length;
  const botScore = Math.round((allowedCount / aiCrawlers.length) * 30);
  const schemaScore = Math.min(30, detectedSchemas.length * 12);
  const llmsScore = hasLlmsTxt ? 20 : 0;
  const metaScore = (title ? 10 : 0) + (metaDescription ? 10 : 0);
  const readinessScore = Math.min(100, botScore + schemaScore + llmsScore + metaScore);

  const engineBreakdown: LiveGeoAuditResult["engineBreakdown"] = [
    {
      engine: "Perplexity AI",
      score: Math.min(100, (aiCrawlers[2].allowed ? 45 : 10) + schemaScore + (hasLlmsTxt ? 25 : 5)),
      status: readinessScore >= 80 ? "EXCELLENT" : readinessScore >= 55 ? "GOOD" : "NEEDS_WORK",
    },
    {
      engine: "ChatGPT Search",
      score: Math.min(100, (aiCrawlers[0].allowed ? 45 : 10) + schemaScore + (metaDescription ? 25 : 5)),
      status: readinessScore >= 80 ? "EXCELLENT" : readinessScore >= 55 ? "GOOD" : "NEEDS_WORK",
    },
    {
      engine: "Google AI Overviews",
      score: Math.min(100, (aiCrawlers[3].allowed ? 40 : 10) + schemaScore + metaScore + 10),
      status: readinessScore >= 80 ? "EXCELLENT" : readinessScore >= 55 ? "GOOD" : "NEEDS_WORK",
    },
  ];

  const entityConsistency: LiveGeoAuditResult["entityConsistency"] = [
    {
      entity: "Schema.org Structured Entities (JSON-LD)",
      status: detectedSchemas.length > 0 ? "VERIFIED" : "MISSING",
      notes:
        detectedSchemas.length > 0
          ? `Detected live JSON-LD types: ${detectedSchemas.join(", ")}.`
          : "No JSON-LD schema blocks found on the homepage. Add Organization & FAQPage schema.",
    },
    {
      entity: "/llms.txt AI Discovery Manifest",
      status: hasLlmsTxt ? "VERIFIED" : "MISSING",
      notes: hasLlmsTxt
        ? `Live /llms.txt detected (${llmsRes.text.trim().length} bytes).`
        : "No /llms.txt found at domain root. Deploy the generated llms.txt below for LLM crawlers.",
    },
    {
      entity: "AI Crawler Robots Directives",
      status: allowedCount === aiCrawlers.length ? "VERIFIED" : "WARNING",
      notes: `${allowedCount}/${aiCrawlers.length} major AI crawlers allowed in robots.txt.`,
    },
    {
      entity: "Semantic Title & Description Signals",
      status: title && metaDescription ? "VERIFIED" : "WARNING",
      notes:
        title && metaDescription
          ? `Title (${title.length} chars) & Meta Description (${metaDescription.length} chars) ready for citation snippets.`
          : "Missing title or meta description weakens LLM answer extraction.",
    },
  ];

  const aiArtifacts = await generateGeoArtifactsWithGemini({
    brandName,
    url: pageRes.finalUrl,
    title,
    metaDescription,
    industry: args.industry,
  });

  const fallbackFaqs = [
    {
      question: `What does ${brandName} offer?`,
      answer:
        metaDescription ||
        `${brandName} provides modern products and services accessible at ${pageRes.finalUrl}.`,
      targetUrl: pageRes.finalUrl,
    },
    {
      question: `How can customers get started with ${brandName}?`,
      answer: `Visit ${pageRes.finalUrl} to explore solutions, documentation, and direct onboarding options.`,
      targetUrl: pageRes.finalUrl,
    },
  ];

  const fallbackLlmsTxt = `# ${brandName}
> ${metaDescription || title || `Official AI discovery manifest for ${brandName}`}

## Canonical Website
- Homepage: ${pageRes.finalUrl}
- Sitemap: ${origin}/sitemap.xml

## Structured Entities
- Detected Schema Types: ${detectedSchemas.length > 0 ? detectedSchemas.join(", ") : "Organization, FAQPage (Recommended)"}
`;

  return {
    url: pageRes.finalUrl,
    auditedAt: new Date().toISOString(),
    readinessScore,
    authoritativeCitationsCount:
      detectedSchemas.length + (hasLlmsTxt ? 1 : 0) + (title && metaDescription ? 1 : 0),
    aiCrawlers,
    engineBreakdown,
    entityConsistency,
    faqSchemaSuggestions: aiArtifacts?.faqs || fallbackFaqs,
    generatedLlmsTxt: hasLlmsTxt ? llmsRes.text : aiArtifacts?.llmsTxt || fallbackLlmsTxt,
    detectedSchemas,
  };
}

export async function runLiveContentOptimization(args: {
  url: string;
  targetKeyword?: string;
  brandName?: string;
}): Promise<ContentOptimizationItem> {
  const parsed = normalizePublicUrl(args.url);
  const pageRes = await fetchWithTimeout(parsed.toString(), 12000);
  const html = pageRes.text || "";

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const currentTitle = (titleMatch?.[1] || "").replace(/\s+/g, " ").trim() || "(Missing <title>)";
  const currentMeta =
    extractMetaContent(html, "name", "description") || "(Missing meta description)";
  const ogTitle = extractMetaContent(html, "property", "og:title");
  const ogDesc = extractMetaContent(html, "property", "og:description");
  const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
  const h2Count = (html.match(/<h2[\s>]/gi) || []).length;

  // Count real internal <a href="..."> links (same origin or relative path)
  const hrefMatches = Array.from(html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>/gi));
  let internalLinkCount = 0;
  for (const m of hrefMatches) {
    const href = (m[1] || "").trim();
    if (!href || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) {
      continue;
    }
    if (href.startsWith("/") && !href.startsWith("//")) {
      internalLinkCount += 1;
    } else {
      try {
        if (new URL(href, parsed.origin).origin === parsed.origin) {
          internalLinkCount += 1;
        }
      } catch {
        // ignore invalid href
      }
    }
  }

  const headingTexts = Array.from(html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi))
    .map((m) => stripTags(m[1] || ""))
    .filter(Boolean)
    .slice(0, 8);
  const bodyText = stripTags(html).slice(0, 1500);
  const richContext = [
    ogTitle ? `OG Title: ${ogTitle}` : "",
    ogDesc ? `OG Description: ${ogDesc}` : "",
    headingTexts.length > 0 ? `Headings: ${headingTexts.join(" | ")}` : "",
    bodyText ? `Body Text: ${bodyText}` : "SPA Note: Body is client-rendered; rely on Title, Meta, and OG tags.",
  ]
    .filter(Boolean)
    .join("\n");

  const siteHostLabel = parsed.hostname.replace(/^www\./, "").split(".")[0] || "Brand";
  const titleSitePart =
    currentTitle !== "(Missing <title>)"
      ? currentTitle.split(/[|\-–—:]/)[0]?.trim()
      : "";
  const isSameBrandDomain = Boolean(
    args.brandName &&
      titleSitePart &&
      titleSitePart.toLowerCase().includes(args.brandName.trim().toLowerCase())
  );
  const pageBrand =
    isSameBrandDomain && args.brandName
      ? args.brandName.trim()
      : titleSitePart || siteHostLabel.charAt(0).toUpperCase() + siteHostLabel.slice(1);

  const inferredTopic =
    currentMeta !== "(Missing meta description)"
      ? currentMeta.split(/[.—–-]/)[0]?.replace(/^.*?\bis\s+a\s+/i, "").trim().slice(0, 48)
      : "";
  const kw = args.targetKeyword?.trim() || inferredTopic || pageBrand;

  const titleScore =
    currentTitle === "(Missing <title>)"
      ? 20
      : currentTitle.length >= 30 && currentTitle.length <= 60
      ? 90
      : 65;
  const metaScore =
    currentMeta === "(Missing meta description)"
      ? 20
      : currentMeta.length >= 110 && currentMeta.length <= 160
      ? 90
      : 65;

  let aiData: {
    recommendedTitle?: string;
    recommendedMeta?: string;
    headingSuggestion?: string;
    recommendedAnchors?: string[];
    recommendedActions?: string[];
    intentScore?: number;
  } | null = null;

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const prompt = `You are a Principal Technical SEO & Copywriting Strategist.
Analyze this live webpage and return STRICT JSON only (no markdown fences):
URL: ${pageRes.finalUrl}
Site / Brand: ${pageBrand}
Target Keyword: ${kw}
Current Title (${currentTitle.length} chars): ${currentTitle}
Current Meta Description (${currentMeta.length} chars): ${currentMeta}
H1 count: ${h1Count}, H2 count: ${h2Count}, Internal links: ${internalLinkCount}
${richContext}

Return JSON:
{
  "intentScore": 84,
  "recommendedTitle": "... (strictly 45-60 chars including target keyword)",
  "recommendedMeta": "... (strictly 125-155 chars compelling CTA + keyword)",
  "headingSuggestion": "1-2 sentence recommendation on H1/H2 hierarchy",
  "recommendedAnchors": ["anchor 1", "anchor 2", "anchor 3"],
  "recommendedActions": ["action 1", "action 2", "action 3"]
}`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.3,
              maxOutputTokens: 800,
              responseMimeType: "application/json",
            },
          }),
        }
      );
      if (res.ok) {
        const d: any = await res.json();
        const raw = d?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        aiData = JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim());
      }
    } catch {
      aiData = null;
    }
  }

  const headingsStatus: "OPTIMAL" | "ISSUE" =
    h1Count === 1 && h2Count >= 2 ? "OPTIMAL" : "ISSUE";

  return {
    id: `opt-${Date.now()}`,
    url: pageRes.finalUrl,
    searchIntentAlignmentScore:
      typeof aiData?.intentScore === "number"
        ? Math.max(10, Math.min(100, Math.round(aiData.intentScore)))
        : Math.round((titleScore + metaScore + (headingsStatus === "OPTIMAL" ? 90 : 55)) / 3),
    titleTag: {
      current: currentTitle,
      recommended:
        aiData?.recommendedTitle ||
        (kw.toLowerCase() === pageBrand.toLowerCase()
          ? `${pageBrand} — Official Platform & Solutions`
          : `${pageBrand} | ${kw}`
        ).slice(0, 60),
      score: titleScore,
    },
    metaDescription: {
      current: currentMeta,
      recommended:
        aiData?.recommendedMeta ||
        (currentMeta !== "(Missing meta description)" && currentMeta.length >= 110 && currentMeta.length <= 160
          ? currentMeta
          : `${pageBrand}: ${kw}. Explore features, workflows, and get started online today.`).slice(0, 160),
      score: metaScore,
    },
    headingsAnalysis: {
      h1Count,
      h2Count,
      status: headingsStatus,
      suggestion:
        aiData?.headingSuggestion ||
        (h1Count === 0
          ? "Add one primary <h1> containing your target keyword and structure subsections with <h2> tags."
          : h1Count > 1
          ? `Reduce ${h1Count} <h1> tags to a single primary <h1> and use <h2> for sub-sections.`
          : h2Count < 2
          ? `1 primary <h1> detected, but only ${h2Count} <h2> subheading(s) found. Add 2–4 descriptive <h2> sections for stronger topical structure.`
          : "Heading hierarchy has 1 primary <h1> and multiple <h2> subheadings."),
    },
    internalLinks: {
      count: internalLinkCount,
      recommendedAnchors:
        Array.isArray(aiData?.recommendedAnchors) && aiData.recommendedAnchors.length > 0
          ? aiData.recommendedAnchors.slice(0, 4)
          : [kw, `${pageBrand} features`, `${pageBrand} pricing & demo`],
    },
    recommendedActions:
      Array.isArray(aiData?.recommendedActions) && aiData.recommendedActions.length > 0
        ? aiData.recommendedActions.slice(0, 4)
        : [
            `Ensure <title> stays 45–60 characters featuring "${kw}".`,
            internalLinkCount === 0 && bodyText.length < 100
              ? "Detected client-rendered SPA shell (<div id='root'>): add SSR/prerendering for stronger Googlebot & AI crawler indexing."
              : "Keep <meta name=\"description\"> within 125–155 characters with a clear CTA.",
            "Add FAQPage & Organization JSON-LD schema and descriptive <h2> subheadings.",
          ],
  };
}
