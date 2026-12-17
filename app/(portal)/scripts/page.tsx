import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { GuidedScriptPage } from "@/components/agent/scripts/GuidedScriptPage";

export const dynamic = "force-dynamic";

export default async function ScriptsPage({
  searchParams,
}: {
  searchParams: Promise<{ leadId?: string }>;
}) {
  const { leadId } = await searchParams;
  const session = await auth();
  const user = session!.user;

  const [lead, agent] = await Promise.all([
    leadId
      ? db.lead.findFirst({
          // Agents only ever get their own leads' details auto-filled here,
          // same scoping as the lead detail page itself — managers/admins
          // can pull up any lead the same way they can elsewhere in the app.
          where: user.role === "AGENT" ? { id: leadId, assignedAgentId: user.id } : { id: leadId },
          select: {
            firstName: true,
            lastName: true,
            phone: true,
            email: true,
            state: true,
            beneficiary: true,
            beneficiaryRelationship: true,
          },
        })
      : null,
    db.user.findUnique({ where: { id: user.id }, select: { phone: true } }),
  ]);

  return (
    <GuidedScriptPage
      agentName={user.name ?? "Agent"}
      agentPhone={agent?.phone ?? null}
      isAdmin={user.role === "ADMIN"}
      lead={lead}
    />
  );
}
