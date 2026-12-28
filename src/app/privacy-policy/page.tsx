import type { Metadata } from "next";
import { LegalPageLayout } from "@/components/legal/LegalPageLayout";
import { CONTACT_EMAIL } from "@/lib/landing/project-data";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How OmniBrand OS collects, encrypts, processes, and protects your workspace, social media OAuth tokens, and communication data.",
  alternates: { canonical: "/privacy-policy" },
};

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout
      badge="Legal & Compliance"
      title="Privacy Policy"
      lastUpdated="December 28, 2026"
      activePath="/privacy-policy"
    >
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">1. Overview</h2>
        <p>
          OmniBrand OS (&ldquo;OmniBrand&rdquo;, &ldquo;we&rdquo;, &ldquo;our&rdquo;) provides a multi-tenant social media
          marketing, AI content studio, CRM, and CPaaS communication platform. This Privacy Policy explains how we
          collect, use, encrypt, and protect information when you use our web application and connected third-party
          integrations (including Meta Facebook Pages, Instagram Professional, Google / YouTube, LinkedIn, and SMSCloudHub).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">2. Information We Collect</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-[#ffffff]">Account &amp; Workspace Data:</strong> Name, work email address, phone
            number (when signing in via SMS OTP), organization name, workspace membership, and role.
          </li>
          <li>
            <strong className="text-[#ffffff]">Connected Social Account Data:</strong> When you authorize Meta (Facebook
            Pages / Instagram), LinkedIn, or Google/YouTube via OAuth 2.0, we store your Page/Account IDs, usernames,
            granted scopes, and encrypted access/refresh tokens.
          </li>
          <li>
            <strong className="text-[#ffffff]">Content &amp; Engagement Metrics:</strong> Captions, hashtags, media
            assets uploaded to Supabase Storage, scheduled publish jobs, and read-only engagement metrics (likes,
            comments, shares, views/impressions) fetched at your request.
          </li>
          <li>
            <strong className="text-[#ffffff]">Security &amp; Audit Logs:</strong> IP address, user agent, timestamps,
            and correlation IDs for multi-tenant security auditing and rate-limiting.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">3. How We Use Your Data</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>To authenticate your session and enforce strict multi-tenant workspace isolation.</li>
          <li>To publish posts, photos, reels, or scheduled campaigns only when explicitly authorized by you.</li>
          <li>To display live post telemetry (reactions, comments, shares, impressions) inside your workspace dashboard.</li>
          <li>To send one-time verification codes (OTP) or authorized customer campaigns via configured CPaaS providers.</li>
        </ul>
        <p className="text-[#a6a3c2]">
          We never sell your personal data, contact lists, or social media tokens to third parties, and we never use
          your private workspace data or Meta/Google user data to train third-party advertising models.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">4. Encryption, Storage &amp; Security</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-[#ffffff]">Token Encryption:</strong> All OAuth access tokens and API credentials
            are encrypted at rest using <strong className="text-[#ffffff]">AES-256-GCM</strong> authenticated encryption
            with versioned KMS master keys.
          </li>
          <li>
            <strong className="text-[#ffffff]">Session Security:</strong> Authenticated sessions use{" "}
            <code className="text-[#c4b5fd]">HttpOnly</code>, HMAC-SHA256 signed cookies and Supabase Row-Level
            Security (RLS).
          </li>
          <li>
            <strong className="text-[#ffffff]">Media Storage:</strong> Published campaign assets are stored in isolated
            workspace paths in Supabase Storage.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">5. Data Retention &amp; Deletion</h2>
        <p>
          We retain your account and connected social tokens only while your workspace remains active. You may disconnect
          any social account at any time from <strong className="text-[#ffffff]">Social Media Hub</strong>, which
          immediately revokes the stored token and marks it revoked. For full account or Meta data deletion steps, visit
          our <a href="/data-deletion" className="text-[#c4b5fd] underline hover:text-[#ffffff]">Data Deletion page</a>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">6. Contact Us</h2>
        <p>
          For privacy questions, GDPR/CCPA requests, or security reports, contact us at{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#c8ff3d] font-semibold underline">
            {CONTACT_EMAIL}
          </a>.
        </p>
      </section>
    </LegalPageLayout>
  );
}
