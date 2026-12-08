import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/session";
import { fullPlatform } from "@/lib/plan";

export default async function Home() {
  const { org } = await requireAgent();
  redirect((await fullPlatform(org.id)) ? "/dashboard" : "/outbound");
}
