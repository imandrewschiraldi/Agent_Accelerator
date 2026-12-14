import Link from "next/link";
import { auth } from "@/lib/auth";
import { SubmitPolicyPanel } from "@/components/portal/SubmitPolicyPanel";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default async function SubmitPolicyPage() {
  const session = await auth();

  return (
    <div>
      <PageHeading slug="submit-policy" alt="Submit Policy" />
      <Link
        href="/overview"
        className="mb-4 inline-block text-sm text-muted hover:text-foreground"
      >
        &larr; Back to Overview
      </Link>
      <SubmitPolicyPanel isAgent={session?.user.role === "AGENT"} agentName={session?.user.name} />
    </div>
  );
}
