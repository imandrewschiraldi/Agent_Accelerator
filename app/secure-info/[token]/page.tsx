import { Lock } from "lucide-react";
import { db } from "@/lib/db";
import { hashIntakeToken } from "@/lib/clientIntakeLink";
import { SecureIntakeForm } from "@/components/public/SecureIntakeForm";

export const dynamic = "force-dynamic";

// Public, unauthenticated page — reached only via the exact single-use link
// an agent sends a client (see lib/clientIntakeLink.ts). Deliberately
// outside the (portal) route group: no sidebar, no session required, and
// its own navy/white "SecuredInsuredClient" presentation rather than the
// app's usual copper/dark theme — meant to read as a dedicated secure
// intake page a client can trust, not an internal CRM screen.
export default async function SecureInfoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const tokenHash = hashIntakeToken(token);
  const link = await db.clientIntakeLink.findUnique({
    where: { tokenHash },
    select: { expiresAt: true, usedAt: true, lead: { select: { firstName: true } } },
  });
  const isValid = !!link && !link.usedAt && link.expiresAt > new Date();

  return (
    <div className="flex min-h-screen flex-col items-center bg-[#0a1a33] px-4 py-12">
      <div className="mb-8 flex items-center gap-2.5">
        <Lock className="h-6 w-6 text-white" />
        <span className="font-condensed text-xl font-extrabold tracking-wide text-white">SecuredInsuredClient</span>
      </div>

      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0e2142] p-6 shadow-2xl sm:p-8">
        {isValid ? (
          <SecureIntakeForm token={token} firstName={link!.lead.firstName} />
        ) : (
          <div className="text-center">
            <p className="text-sm text-white/70">
              This secure link is invalid, already used, or has expired. Ask your agent to send you a new one.
            </p>
          </div>
        )}
      </div>

      <p className="mt-6 max-w-md text-center text-[11px] text-white/40">
        Submitted directly to your agent over a secure, encrypted connection.
      </p>
    </div>
  );
}
