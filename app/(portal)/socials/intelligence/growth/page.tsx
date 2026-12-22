import { redirect } from "next/navigation";

// Growth Intelligence folded into Analytics as its "Growth" tab — kept
// as a redirect, not a deletion, so an old bookmark or link still lands
// somewhere useful instead of 404ing.
export default function Redirect() {
  redirect("/socials/platforms/all?tab=growth");
}
