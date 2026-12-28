import type { Metadata } from "next";
import { LegalPageLayout } from "@/components/legal/LegalPageLayout";
import { CONTACT_EMAIL } from "@/lib/landing/project-data";

export const metadata: Metadata = {
  title: "User Data Deletion Instructions",
  description:
    "Step-by-step instructions to disconnect your Facebook, Instagram, Google, or LinkedIn accounts and request complete data deletion from OmniBrand OS.",
  alternates: { canonical: "/data-deletion" },
};

export default function DataDeletionPage({
  searchParams,
}: {
  searchParams?: { code?: string };
}) {
  const confirmationCode = searchParams?.code;

  return (
    <LegalPageLayout
      badge="User Privacy & Meta Compliance"
      title="User Data Deletion Instructions"
      lastUpdated="December 28, 2026"
      activePath="/data-deletion"
    >
      {confirmationCode && (
        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/50 p-4 text-emerald-200">
          <p className="font-bold text-sm">Data Deletion Request Confirmed</p>
          <p className="mt-1 text-xs font-mono">
            Confirmation Code: <span className="text-[#ffffff] font-bold">{confirmationCode}</span>
          </p>
          <p className="mt-1 text-xs text-emerald-300/90">
            Associated Meta OAuth tokens have been revoked and scheduled for purge.
          </p>
        </div>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">1. Disconnect Directly Inside OmniBrand OS (Instant)</h2>
        <ol className="list-decimal pl-5 space-y-1.5">
          <li>Sign in to your OmniBrand OS workspace and open <strong className="text-[#ffffff]">02 Social Media Hub</strong>.</li>
          <li>Locate your connected Facebook Page, Instagram Professional account, or other social channel.</li>
          <li>
            Click <strong className="text-[#ffffff]">Disconnect</strong>. OmniBrand immediately revokes the OAuth
            permissions with Meta and removes active access tokens from your workspace.
          </li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">2. Remove OmniBrand via Facebook Settings</h2>
        <ol className="list-decimal pl-5 space-y-1.5">
          <li>Go to your Facebook Account <strong className="text-[#ffffff]">Settings &amp; Privacy → Settings</strong>.</li>
          <li>Click <strong className="text-[#ffffff]">Security and Login → Business Integrations</strong> (or visit <code className="text-[#c4b5fd]">facebook.com/settings?tab=business_tools</code>).</li>
          <li>Find <strong className="text-[#ffffff]">OmniBrand</strong> in the list and click <strong className="text-[#ffffff]">Remove</strong>.</li>
          <li>
            Facebook will automatically notify our endpoint (<code className="text-[#c4b5fd]">POST /api/meta/data-deletion</code>)
            and return a confirmation code for your deletion request.
          </li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold text-[#ffffff]">3. Request Complete Workspace &amp; Account Purge</h2>
        <p>
          If you want all workspace records (user profile, brands, campaigns, uploaded media assets, contacts, and audit
          logs) permanently deleted from our PostgreSQL database and Supabase Storage, email{" "}
          <a href={`mailto:${CONTACT_EMAIL}?subject=OmniBrand%20Data%20Deletion%20Request`} className="text-[#c8ff3d] font-semibold underline">
            {CONTACT_EMAIL}
          </a>{" "}
          from your registered email address with the subject <strong className="text-[#ffffff]">&ldquo;Data Deletion Request&rdquo;</strong>.
          We process all verified deletion requests within 48 hours.
        </p>
      </section>
    </LegalPageLayout>
  );
}
