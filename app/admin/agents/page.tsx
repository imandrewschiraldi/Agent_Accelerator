import { redirect } from "next/navigation";

// Agents moved into the Team page (Hierarchy + Agents tabs) at /hierarchy —
// kept as a redirect, not a deletion, so an old bookmark or link still
// lands somewhere useful instead of 404ing.
export default function Redirect() {
  redirect("/hierarchy?tab=agents");
}
