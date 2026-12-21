import { redirect } from "next/navigation";

// Manager Branding moved into the consolidated Agency Settings page — kept
// as a redirect, not a deletion, so an old bookmark or link still lands
// somewhere useful instead of 404ing.
export default function Redirect() {
  redirect("/admin/agency-settings?tab=branding");
}
