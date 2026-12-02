import { AutomationsPanel } from "@/components/admin/AutomationsPanel";

export const dynamic = "force-dynamic";

export default function AdminAutomationsPage() {
  return (
    <div>
      <h1 className="font-condensed mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">
        Automations
      </h1>
      <AutomationsPanel />
    </div>
  );
}
