import type { Metadata } from "next";
import { LegalPageLayout } from "@/components/legal/LegalPageLayout";
import { CONTACT_EMAIL } from "@/lib/landing/project-data";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms and conditions governing the use of OmniBrand OS, multi-tenant workspaces, social publishing integrations, and CPaaS messaging.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPageLayout
      badge="Legal & Compliance"
      title="Terms of Service"
      lastUpdated="December 28, 2026"
      activePath="/terms"
    >
      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">1. Acceptance of Terms</h2>
        <p>
          By creating an account or accessing OmniBrand OS, you agree to be bound by these Terms of Service and all
          applicable laws. If you are using OmniBrand on behalf of an organization or agency, you represent that you
          have authority to bind that organization to these terms.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">2. Account &amp; Workspace Responsibilities</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>You are responsible for maintaining the security of your login credentials, API keys, and connected social accounts.</li>
          <li>Each organization receives isolated multi-tenant workspaces; you must not attempt to probe or access other tenants&apos; data.</li>
          <li>You retain 100% ownership of all brand kits, creative assets, captions, and contact lists you upload or publish.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">3. Third-Party Platform &amp; Messaging Compliance</h2>
        <p>
          When connecting Facebook Pages, Instagram Professional accounts, LinkedIn, Google/YouTube, or CPaaS SMS
          providers (such as SMSCloudHub), you agree to comply with each platform&apos;s official terms and policies:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>No spam, unsolicited bulk messaging, or deceptive content.</li>
          <li>Explicit recipient opt-in consent and DLT/template compliance where required by regional telecom regulations.</li>
          <li>Adherence to Meta Platform Terms, Google API Services User Data Policy, and LinkedIn API Terms.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">4. AI-Generated Content &amp; Credits</h2>
        <p>
          AI-generated captions, hashtags, images, and agent recommendations are provided to assist your marketing
          workflows. You are responsible for reviewing and approving content prior to publishing. Usage is metered
          according to your workspace&apos;s AI credit and messaging quotas.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">5. Service Availability &amp; Termination</h2>
        <p>
          We strive for high availability across our cloud infrastructure. We may suspend or terminate workspaces that
          engage in abuse, security violations, or spam. You may cancel or request full data deletion at any time.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">6. Contact</h2>
        <p>
          Questions regarding these Terms can be sent to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-[#c8ff3d] font-semibold underline">
            {CONTACT_EMAIL}
          </a>.
        </p>
      </section>
    </LegalPageLayout>
  );
}
