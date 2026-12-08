import { requireAgent } from "@/lib/session";
import { Logo } from "@/components/Logo";
import { Nav } from "@/components/Nav";
import { SyncBanner } from "@/components/SyncBanner";
import { TaskNotifier } from "@/components/TaskNotifier";
import { localParts, zonedTime } from "@/lib/time";
import { markAlertsRead, signOut } from "@/lib/actions";

function startOfToday(timeZone: string) {
  const p = localParts(new Date(), timeZone);
  return zonedTime(p.year, p.month, p.day, 0, 0, timeZone).toISOString();
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase, agent, org } = await requireAgent();
  const { count: textsToday } = await supabase
    .from("communications")
    .select("id", { count: "exact", head: true })
    .eq("agent_id", agent.id)
    .eq("type", "sms")
    .eq("direction", "outbound")
    .gte("created_at", startOfToday(org.timezone));
  const { data: alerts } = await supabase
    .from("alerts")
    .select("id, kind, message, contact_id, created_at")
    .eq("agent_id", agent.id)
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(5);

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-brand px-3 py-5">
        <div className="px-2 pb-6">
          <Logo light />
        </div>
        <Nav isAdmin={agent.role === "admin"} unread={alerts?.length ?? 0} textsToday={textsToday ?? 0} dailyCap={agent.daily_send_cap} />
        <div className="mt-4 space-y-2 border-t border-white/10 px-2 pt-4 text-xs text-white/60">
          <div className="truncate font-medium text-white">{agent.full_name}</div>
          <div className="truncate">{agent.email}</div>
          <form action={signOut}>
            <button className="text-mint hover:underline">Sign out</button>
          </form>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <SyncBanner hasSheet={!!agent.google_sheet_id} />
        {alerts && alerts.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-6 py-2 text-sm text-amber-900">
            <strong>{alerts.length} alert{alerts.length > 1 ? "s" : ""}:</strong>
            <span className="truncate">{alerts[0].message}</span>
            <form action={markAlertsRead} className="ml-auto">
              <button className="text-xs font-medium underline">Dismiss all</button>
            </form>
          </div>
        ) : null}
        <main className="flex-1 px-6 py-6">{children}</main>
        <TaskNotifier />
      </div>
    </div>
  );
}
