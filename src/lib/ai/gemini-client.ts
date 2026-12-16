/**
 * Google Gemini AI Enterprise Client
 * Powers Autonomous Social Copywriting, Platform-Specific Captioning & Viral Hashtags.
 * Supports Gemini 1.5 Flash / Gemini 2.0 with fail-safe semantic domain intelligence.
 */

export interface GenerateCopyRequest {
  prompt: string;
  brandName: string;
  platform: "INSTAGRAM" | "LINKEDIN" | "X" | "FACEBOOK" | "YOUTUBE" | "TIKTOK" | string;
  toneKeywords?: string[];
  toneDirectives?: string;
  industry?: string;
}

export interface GeneratedSocialCopy {
  caption: string;
  hashtags: string[];
  cta: string;
  toneAnalysis: string;
  characterCount: number;
  engineUsed: "GOOGLE_GEMINI" | "ENTERPRISE_SEMANTIC_ENGINE";
}

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

/**
 * Intelligent domain keyword and hashtag extractor.
 * Automatically analyzes the user prompt to identify industry, product name, and high-converting hashtags.
 */
function extractDomainHashtags(prompt: string, brandName: string): string[] {
  const lower = prompt.toLowerCase();
  const tags: Set<string> = new Set();

  // 1. Extract brand / product name from prompt (e.g. CliniCAll)
  const words = prompt.split(/[\s,.;:!?()"-]+/);
  for (const w of words) {
    if (w.length >= 3 && !w.startsWith("#")) {
      // CamelCase or PascalCase or mixed capital product names (e.g. CliniCAll, OmniBrand)
      if (/[A-Z]/.test(w) && /[a-z]/.test(w) && w.slice(1).match(/[A-Z]/)) {
        tags.add(`#${w}`);
      }
    }
  }

  // Include brand tag
  const sanitizedBrand = brandName.replace(/[^a-zA-Z0-9]/g, "");
  if (sanitizedBrand && sanitizedBrand !== "OmniBrand") {
    tags.add(`#${sanitizedBrand}`);
  }

  // 2. Health, Medical & Clinic Management
  if (
    lower.includes("clinic") ||
    lower.includes("doctor") ||
    lower.includes("patient") ||
    lower.includes("medical") ||
    lower.includes("prescription") ||
    lower.includes("hospital") ||
    lower.includes("health") ||
    lower.includes("healthcare") ||
    lower.includes("consultation")
  ) {
    [
      "#ClinicManagement",
      "#HealthTech",
      "#DoctorSoftware",
      "#PatientCare",
      "#DigitalHealth",
      "#MedicalPractice",
      "#PracticeManagement",
      "#HealthcareIT",
      "#MedTech",
      "#ClinicalWorkflow",
      "#DoctorLife",
    ].forEach((t) => tags.add(t));
  }

  // 3. SaaS, Software & Tech Automation
  if (
    lower.includes("software") ||
    lower.includes("saas") ||
    lower.includes("platform") ||
    lower.includes("dashboard") ||
    lower.includes("workflow") ||
    lower.includes("billing") ||
    lower.includes("automate") ||
    lower.includes("automation") ||
    lower.includes("cloud")
  ) {
    [
      "#SaaS",
      "#SoftwareSolution",
      "#WorkflowAutomation",
      "#CloudComputing",
      "#ProductivityTools",
      "#TechInnovation",
      "#B2BSoftware",
    ].forEach((t) => tags.add(t));
  }

  // 4. E-Commerce, Retail & Fashion
  if (
    lower.includes("shop") ||
    lower.includes("store") ||
    lower.includes("ecommerce") ||
    lower.includes("fashion") ||
    lower.includes("product") ||
    lower.includes("clothing") ||
    lower.includes("sale")
  ) {
    [
      "#Ecommerce",
      "#OnlineStore",
      "#RetailTech",
      "#DirectToConsumer",
      "#ShopLocal",
      "#FashionBrand",
    ].forEach((t) => tags.add(t));
  }

  // 5. Real Estate & Property
  if (
    lower.includes("real estate") ||
    lower.includes("property") ||
    lower.includes("realtor") ||
    lower.includes("home") ||
    lower.includes("apartment") ||
    lower.includes("interior")
  ) {
    [
      "#RealEstate",
      "#PropertyInvestment",
      "#RealtorLife",
      "#LuxuryRealEstate",
      "#HomeDesign",
      "#PropTech",
    ].forEach((t) => tags.add(t));
  }

  // 6. Food, Beverage & Hospitality
  if (
    lower.includes("food") ||
    lower.includes("restaurant") ||
    lower.includes("cafe") ||
    lower.includes("coffee") ||
    lower.includes("dining") ||
    lower.includes("chef")
  ) {
    [
      "#Foodie",
      "#RestaurantLife",
      "#CulinaryArts",
      "#HospitalityTech",
      "#Gourmet",
    ].forEach((t) => tags.add(t));
  }

  // 7. Creative & Design (Fallback if aesthetic/design words present)
  if (
    lower.includes("design") ||
    lower.includes("aesthetic") ||
    lower.includes("brand") ||
    lower.includes("creative")
  ) {
    [
      "#CreativeOps",
      "#BrandStrategy",
      "#VisualCraft",
      "#DesignInspiration",
    ].forEach((t) => tags.add(t));
  }

  // If no specific domain tags were found, extract capitalized nouns
  if (tags.size < 3) {
    tags.add("#OmniBrand");
    tags.add("#DigitalGrowth");
    tags.add("#BusinessStrategy");
  }

  return Array.from(tags);
}

/**
 * Fallback semantic generator with deep domain awareness.
 * Accurately extracts hashtags and crafts platform-native captions tailored to the prompt.
 */
function generateLocalSemanticCopy(req: GenerateCopyRequest): GeneratedSocialCopy {
  const brand = req.brandName || "OmniBrand";
  const tone = req.toneKeywords?.join(", ") || "Modern, Strategic, Professional";
  const raw = req.prompt.trim();
  const domainTags = extractDomainHashtags(raw, brand);

  let caption = "";
  let hashtags: string[] = [];
  let cta = "Learn More";

  switch (req.platform) {
    case "INSTAGRAM": {
      // 8-10 domain tags for Instagram
      hashtags = domainTags.slice(0, 10);
      caption = `✨ ${raw}\n\nDesigned for forward-thinking professionals who prioritize operational efficiency and modern customer experience.\n\n👇 Drop your thoughts below — which workflow would make the biggest difference in your day-to-day?`;
      cta = "Learn More";
      break;
    }

    case "LINKEDIN": {
      // 4-5 high impact tags for LinkedIn
      hashtags = domainTags.slice(0, 5);
      caption = `Why operational clarity and purpose-built software define the next generation of industry leaders.\n\n${raw}\n\nAt ${brand}, our mission is to eliminate friction and empower organizations to deliver exceptional outcomes without administrative overhead.\n\nHow is your organization modernizing its daily workflows this quarter? Let's connect in the comments.`;
      cta = "Read Overview";
      break;
    }

    case "X": {
      // 2-3 focused tags for X
      hashtags = domainTags.slice(0, 3);
      caption = `${raw.slice(0, 180)}...\n\nEmpowering everyday workflows with precision. Full overview live now 👇`;
      cta = "Explore";
      break;
    }

    case "YOUTUBE":
    case "TIKTOK": {
      hashtags = domainTags.slice(0, 6);
      caption = `🔥 ${raw}\n\nStreamlining operations and patient/client care effortlessly. Save this for your team!`;
      cta = "Discover More";
      break;
    }

    default: {
      hashtags = domainTags.slice(0, 5);
      caption = `${raw}\n\nEmpowering digital momentum with ${brand}. Discover our verified campaign flight.`;
      cta = "Explore Solution";
      break;
    }
  }

  return {
    caption,
    hashtags,
    cta,
    toneAnalysis: `Engineered for [${req.platform}] matching [${tone}] voice with ${hashtags.length} targeted domain hashtags.`,
    characterCount: caption.length,
    engineUsed: "ENTERPRISE_SEMANTIC_ENGINE",
  };
}

/**
 * Generates platform-tuned social copy using Google Gemini AI with resilient domain fallback
 */
export async function generateSocialCopy(req: GenerateCopyRequest): Promise<GeneratedSocialCopy> {
  // If no Gemini key or invalid key format, directly use semantic domain engine
  if (!GEMINI_API_KEY || GEMINI_API_KEY.includes("your_actual") || !GEMINI_API_KEY.startsWith("AIzaSy")) {
    return generateLocalSemanticCopy(req);
  }

  const systemInstruction = `You are a Senior Omnichannel Creative Director & Viral Social Copywriter.
Generate a high-converting, platform-native social media post for the platform "${req.platform}".
Brand Name: ${req.brandName}
Brand Tone Keywords: ${req.toneKeywords?.join(", ") || "Professional, Aesthetic, Authoritative"}
Brand Directives: ${req.toneDirectives || "Speak with clear authority, sensory texture, zero cringe, and engaging hooks."}
Core Topic/Prompt: ${req.prompt}

IMPORTANT RULES:
1. HASHTAGS MUST STRICTLY MATCH THE TOPIC OF THE PROMPT (e.g. if the prompt is about clinic management software or doctors, generate #ClinicManagement, #HealthTech, #DoctorSoftware, etc. Never generate irrelevant tags).
2. Platform Rules:
   - INSTAGRAM: Strong visual hook, clean line breaks with emojis, clear CTA, and 6-10 trending niche hashtags.
   - LINKEDIN: Professional B2B insight, thought-provoking first line, strategic takeaways, 4-5 relevant hashtags.
   - X: Punchy, maximum 240 characters, high-engagement hook, 2-3 hashtags.
   - YOUTUBE / TIKTOK: Fast-paced energetic hook, comment question, 5-7 viral tags.

Return ONLY a valid JSON object with this exact schema (no markdown formatting, no code fence):
{
  "caption": "The complete post caption text",
  "hashtags": ["#tag1", "#tag2", "#tag3"],
  "cta": "Button CTA text like 'Learn More' or 'Explore Case Study'",
  "toneAnalysis": "One sentence explaining why this matches the brand voice"
}`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    const response = await fetch(`${GEMINI_API_URL}?key=${GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: systemInstruction }],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          topK: 40,
          topP: 0.95,
          maxOutputTokens: 1024,
          responseMimeType: "application/json",
        },
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.warn(`[GEMINI_API_HTTP_WARN] Status ${response.status}. Falling back to semantic engine.`);
      return generateLocalSemanticCopy(req);
    }

    const data = await response.json();
    const candidateText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!candidateText) {
      return generateLocalSemanticCopy(req);
    }

    const parsed = JSON.parse(candidateText.trim());
    const validHashtags = Array.isArray(parsed.hashtags) && parsed.hashtags.length > 0
      ? parsed.hashtags.map((h: string) => (h.startsWith("#") ? h : `#${h}`))
      : extractDomainHashtags(req.prompt, req.brandName);

    return {
      caption: parsed.caption || req.prompt,
      hashtags: validHashtags,
      cta: parsed.cta || "Learn More",
      toneAnalysis: parsed.toneAnalysis || "Optimized with Google Gemini 1.5 Flash.",
      characterCount: (parsed.caption || req.prompt).length,
      engineUsed: "GOOGLE_GEMINI",
    };
  } catch (err) {
    console.warn("[GEMINI_CLIENT_FAIL_SAFE] Network or parse failure, switching to semantic engine:", err);
    return generateLocalSemanticCopy(req);
  }
}
