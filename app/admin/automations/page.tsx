import { redirect } from "next/navigation";

// Automations moved into the consolidated Pipeline Settings page — kept as
// a redirect, not a deletion, so an old bookmark or link still lands
// somewhere useful instead of 404ing.
export default function Redirect() {
  redirect("/admin/pipeline-settings?tab=automations");
}
