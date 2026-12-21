"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";

export type AdminTab = {
  key: string;
  label: string;
};

/** Shared tab bar for an admin settings page that consolidates a few
 *  previously-separate sidebar items into one page (e.g. Compliance +
 *  Quick Links + Manager Branding under "Agency Settings") — keeps the
 *  selected tab in the URL's `?tab=` param (not local state) so a direct
 *  link, a notification deep-link, or the browser back button all land on
 *  the right sub-page instead of always the first tab. Renders nothing
 *  when there's only one tab (a role-gated page, e.g. a non-admin manager
 *  who only has access to one of the tabs), since a single-item tab bar is
 *  just noise. */
export function AdminTabs({
  tabs,
  activeKey,
  children,
}: {
  tabs: AdminTab[];
  activeKey: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function select(key: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", key);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div>
      {tabs.length > 1 && (
        <div className="mb-8 flex flex-wrap gap-1 border-b border-border">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => select(tab.key)}
              className={cn(
                "font-condensed -mb-px border-b-2 px-4 py-2.5 text-[13px] font-bold tracking-[0.08em] uppercase transition-colors",
                activeKey === tab.key
                  ? "border-copper text-copper"
                  : "border-transparent text-muted hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}

/** Reads the current tab out of the URL's `?tab=` param, falling back to
 *  the first entry in `tabs` for a bare page load with no param (or an
 *  unrecognized one) — call this from the page itself (a Suspense
 *  boundary is required around anything using useSearchParams in a
 *  server-rendered route) to decide which panel to actually render. */
export function useActiveAdminTab(tabs: AdminTab[]): string {
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab");
  return tabs.some((t) => t.key === requested) ? requested! : tabs[0].key;
}
