import Link from "next/link";
import { auth } from "@/lib/auth";
import { SubmitPolicyPanel } from "@/components/portal/SubmitPolicyPanel";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

// Reachable from both Overview's own button and Book of Business's — the
// back link should name whichever one the agent actually came from, not
// always "Overview", same as every other contextual back link in the app
// (LeadDetailPanel's "Back to Contacts", the Vault's "Back to Vault", ...).
// Both launch points pass `from` explicitly rather than this relying on
// router.back()/browser history, which this app treats as unreliable
// enough to have removed entirely from the header's old generic back
// button.
const BACK_TARGETS: Record<string, { href: string; label: string }> = {
  "book-of-business": { href: "/book-of-business", label: "Book of Business" },
};

export default async function SubmitPolicyPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const session = await auth();
  const { from } = await searchParams;
  const back = (from && BACK_TARGETS[from]) || { href: "/overview", label: "Overview" };

  return (
    <div>
      <PageHeading slug="submit-policy" alt="Submit Policy" />
      <Link
        href={back.href}
        className="mb-4 inline-block text-sm text-muted hover:text-foreground"
      >
        &larr; Back to {back.label}
      </Link>
      <SubmitPolicyPanel isAgent={session?.user.role === "AGENT"} agentName={session?.user.name} />
    </div>
  );
}
