import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/session";
import { crmUnlocked } from "@/lib/plan";

export default async function Home() {
  const { org } = await requireAgent();
  redirect((await crmUnlocked(org.id)) ? "/dashboard" : "/outbound");
}
