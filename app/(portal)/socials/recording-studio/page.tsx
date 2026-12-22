import { redirect } from "next/navigation";

// Recording Studio folded into Production Command Center as its
// "Record" tab — kept as a redirect, not a deletion, so an old bookmark
// or link still lands somewhere useful instead of 404ing.
export default function Redirect() {
  redirect("/socials/production?tab=record");
}
