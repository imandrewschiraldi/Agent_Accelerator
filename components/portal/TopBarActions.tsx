"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/agent/NotificationBell";
import { HEADER_HEIGHT } from "@/components/portal/Sidebar";
import { ProfileMenu } from "@/components/portal/ProfileMenu";
import { QuickLinksMenu } from "@/components/portal/QuickLinksMenu";
import { ThemeMenu } from "@/components/portal/ThemeMenu";

type Role = "ADMIN" | "MANAGER" | "AGENT";
type Profile = { name: string; profileImageUrl: string | null; timeZone?: string | null };

/**
 * Notifications — pulled out of the sidebar footer and into the top-right
 * corner of every page instead, above the copper accent line (HeaderDivider
 * sits at HEADER_HEIGHT). The avatar here is the same ProfileMenu the
 * sidebar footer uses (Profile/Sound/Tour/Log Out), just opening downward
 * instead of upward — no separate Settings icon, since that was just a
 * second link to the same /profile page the menu's own "Profile" item
 * already covers.
 *
 * A.T.L.A.S. used to have its own trigger pill rendered here too — it's
 * since moved into the sidebar as part of the "Ask AI Anything" merge with
 * the sidebar's own search box (see Sidebar.tsx's SidebarSearch and
 * AtlasAssistant), so this header row is just the icon cluster now.
 *
 * The icon cluster is lg+ only: below that, PageHeader already fills this
 * same row with the mobile hamburger + logo, so only the bell (the
 * original, unchanged mobile behavior) renders there.
 *
 * `right-4 sm:right-6 lg:right-10` deliberately mirrors main's own
 * padding — an absolutely positioned child's inset is relative to main's
 * padding-box edge, which ignores that padding entirely (see
 * HeaderDivider's own note on this), so it has to be replicated here to
 * land in the same place normal content's edges do.
 *
 * Omitted entirely on both Scripts and Commission Calculator — each
 * embedded tool's own content scrolls away beneath this outer row (see
 * EmbeddedTool.tsx), so a persistent icon cluster floating on top of it
 * would never scroll away with it, just sit stranded over whatever
 * happened to scroll underneath. "Open in New Tab" lives inside each
 * tool's own header instead, for the same reason — it needs to scroll
 * away with that header, not hover above it.
 */
export function TopBarActions({
  role,
  name,
  initialProfile,
}: {
  role: Role;
  name: string;
  // Seeded server-side (see app/(portal)/layout.tsx and friends, which
  // already fetch this same name/profileImageUrl pair for Sidebar) instead
  // of starting null and waiting on this component's own client-side fetch
  // below — without it, every cross-layout-group navigation (Portal <->
  // Admin <-> Agent are separate layout.tsx files, each mounting a fresh
  // AppShell/TopBarActions) remounted this with profile null again, so the
  // real picture briefly reverted to ProfileMenu's plain-initial fallback
  // before this fetch resolved a beat later. The fetch still runs after
  // mount too, to pick up a picture changed elsewhere in the same session.
  initialProfile?: Profile | null;
}) {
  const pathname = usePathname();
  const [profile, setProfile] = useState<Profile | null>(
    initialProfile ?? null,
  );

  useEffect(() => {
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data?.profile) return;
        setProfile(data.profile);
        // Every calendar-adjacent server-side feature (A.T.L.A.S.'s
        // schedule tool, its "today is..." date grounding, today's
        // production cutoff) falls back to THIS SERVER's own zone —
        // effectively UTC — whenever Profile has no time zone saved,
        // not the viewer's own zone, since none of that runs in their
        // browser. Confirmed live: a signed-in agent with no zone set
        // got an event's time reported five hours off. Silently saving
        // the browser's own detected zone the first time we see none
        // set beats that silently-wrong default; the dropdown in their
        // own Profile page can still correct it.
        if (!data.profile.timeZone) {
          const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
          if (detected) {
            fetch("/api/profile", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ timeZone: detected }),
            }).catch(() => {});
          }
        }
      });
  }, []);

  // Scripts and Commission Calculator are both iframe-embedded tools, each
  // with its own Notifications/Sound/Tour/Sign Out equivalents in its own
  // header — our copy would just sit on top of (and visually block) theirs.
  // Outbound and Socials are meant to look identical to their reference
  // mockups (see HeaderDivider's own NO_OUTER_LINE_PREFIXES for the
  // matching line suppression) — the mockups never had this quick-links/
  // bell/theme/avatar cluster at all, just each page's own plain avatar
  // circle inside its own .topbar (see SuiteHeading), so this was leaking
  // the rest of the app's chrome onto what's supposed to be a distinct,
  // self-contained suite. Was already excluded for /socials; /outbound was
  // missed the first time around.
  if (
    pathname.startsWith("/scripts") ||
    pathname.startsWith("/commission-calculator") ||
    pathname.startsWith("/socials") ||
    pathname.startsWith("/outbound")
  )
    return null;
  // The Vault's own header already has its own PREV/NEXT lead navigation
  // and a bell/avatar-free layout by design — the profile picture,
  // notifications, theme toggle, and quick links would just be clutter
  // competing with it, so this is the one page that hides the whole icon
  // cluster.
  const isVault =
    pathname.startsWith("/agent/vault") ||
    pathname.startsWith("/admin/leads/vault");
  // Admin pages tend to run longer page titles than agent/manager ones, and
  // this whole floating cluster (quick links, theme toggle, notifications,
  // profile picture) sat on top of them. Hidden for ADMIN only — agents and
  // managers keep everything exactly as before.
  const isAdmin = role === "ADMIN";

  const iconCluster = (
    <div className="flex items-center gap-3">
      <QuickLinksMenu />
      <ThemeMenu />
      <NotificationBell />
      <ProfileMenu
        profile={profile}
        name={name}
        role={role}
        collapsed
        showTour={role !== "ADMIN"}
        menuAlign="down"
      />
    </div>
  );

  return (
    <>
      {!isVault && !isAdmin && (
        <div
          className="absolute top-0 right-4 z-40 hidden items-center sm:right-6 lg:right-10 lg:flex"
          style={{ height: HEADER_HEIGHT }}
        >
          {iconCluster}
        </div>
      )}

      {/* Mobile/tablet: unchanged from before — just the bell, same spot. */}
      {!isVault && !isAdmin && (
        <div
          className="absolute top-0 right-4 z-40 flex items-center gap-2 sm:right-6 lg:hidden"
          style={{ height: HEADER_HEIGHT }}
        >
          <NotificationBell />
        </div>
      )}
    </>
  );
}
