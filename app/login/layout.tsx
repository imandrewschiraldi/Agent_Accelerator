import type { Metadata } from "next";

// Overrides the root layout's generic title/description for this one
// route. The login page is the only one Google can actually crawl (every
// other page requires an authenticated session), so it's what ends up in
// search results — without this, Google fell back to supplementing the
// root description with scraped form text ("Sign in to continue Email
// Password Sign In").
export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to Agent Accelerator, Tier 1 Financial's platform for final expense insurance agencies — lead management, commission tracking, compliance, and team hierarchy tools for agents, managers, and admins.",
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
