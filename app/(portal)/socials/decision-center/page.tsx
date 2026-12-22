import { redirect } from "next/navigation";

// Decision Center folded into Daily Briefing as its "Suggestions" tab —
// kept as a redirect, not a deletion, so an old bookmark or link still
// lands somewhere useful instead of 404ing.
export default function Redirect() {
  redirect("/socials/daily-briefing?tab=suggestions");
}
