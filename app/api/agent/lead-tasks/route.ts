import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { agentHasVaultAccess } from "@/lib/vault";

// The page-level "Tasks" tab on the Contacts page — every open task across
// every lead assigned to this agent (callbacks, follow-ups), not scoped to
// one contact. A lead's own detail drawer (LeadTasksPanel) instead passes
// ?leadId= to get just that one contact's tasks — including from a Policy's
// edit modal (for its originating lead), which an admin can open for any
// agent's policy, so this allows any role, not just agent/manager.
export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const agentId = guard.session.user.id;
  const isAdmin = guard.session.user.role === "ADMIN";

  const { searchParams } = new URL(req.url);
  const leadId = searchParams.get("leadId");
  const includeCompleted = searchParams.get("includeCompleted") === "true";

  // Same access rule as the lead's own detail GET route — assigned to this
  // agent, sitting in the shared vault this agent can see, or any lead at
  // all for an admin — so passing an arbitrary leadId can never read
  // another agent's unrelated lead's tasks.
  if (leadId) {
    const canAccessVault = await agentHasVaultAccess(agentId);
    const lead = isAdmin
      ? await db.lead.findUnique({ where: { id: leadId }, select: { id: true } })
      : await db.lead.findFirst({
          where: {
            id: leadId,
            OR: [{ assignedAgentId: agentId }, ...(canAccessVault ? [{ isVaulted: true }] : [])],
          },
          select: { id: true },
        });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }
  }

  const tasks = await db.leadTask.findMany({
    where: {
      ...(leadId
        ? { leadId }
        : { lead: { assignedAgentId: agentId } }),
      ...(includeCompleted ? {} : { completed: false }),
    },
    include: {
      lead: { select: { id: true, firstName: true, lastName: true, phone: true } },
      assignedTo: { select: { id: true, name: true } },
    },
    orderBy: [{ completed: "asc" }, { dueAt: "asc" }],
  });

  return NextResponse.json({ tasks });
}

export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const agentId = guard.session.user.id;
  const isAdmin = guard.session.user.role === "ADMIN";

  const body = await req.json().catch(() => null);
  const leadId = typeof body?.leadId === "string" ? body.leadId : "";
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  const dueAt = typeof body?.dueAt === "string" && body.dueAt ? new Date(body.dueAt) : null;
  const assignedToId = typeof body?.assignedToId === "string" ? body.assignedToId : agentId;

  if (!leadId) return NextResponse.json({ error: "leadId is required" }, { status: 400 });
  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });

  const lead = isAdmin
    ? await db.lead.findUnique({ where: { id: leadId } })
    : await db.lead.findFirst({ where: { id: leadId, assignedAgentId: agentId } });
  if (!lead) return NextResponse.json({ error: "Lead not found" }, { status: 404 });

  const task = await db.leadTask.create({
    data: {
      leadId,
      title,
      description: description || null,
      dueAt,
      assignedToId,
      createdById: agentId,
    },
    include: {
      lead: { select: { id: true, firstName: true, lastName: true, phone: true } },
      assignedTo: { select: { id: true, name: true } },
    },
  });
  return NextResponse.json({ task }, { status: 201 });
}
