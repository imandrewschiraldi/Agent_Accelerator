import { redirect } from "next/navigation";

// Commission Import moved into the consolidated Commissions page — kept as
// a redirect, not a deletion, so an old bookmark or link still lands
// somewhere useful instead of 404ing.
export default function Redirect() {
  redirect("/admin/commissions?tab=import");
}
