"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  LayoutDashboard,
  Building2,
  Trophy,
  BookOpen,
  FileBarChart2,
  Network,
  Users,
  Archive,
  GraduationCap,
  FileText,
  Calculator,
  Quote,
  MessagesSquare,
  Percent,
  Landmark,
  Radar,
  Stethoscope,
  ShoppingCart,
  Kanban,
  Gauge,
  CalendarDays,
  ListChecks,
  ChevronsLeft,
  ChevronsRight,
  Sparkles,
  Mic,
  X,
  Link2,
  ShieldCheck,
  Inbox,
  Megaphone,
  Bot,
  Settings,
  Lock,
  Share2,
  CalendarClock,
  Scissors,
  Layers,
  BookText,
  LucideIcon,
  Newspaper,
  Compass,
  TrendingUp,
  Swords,
  Clapperboard,
  Video,
  FlaskConical,
} from "lucide-react";
import type { IconType } from "react-icons";
import { SiInstagram, SiX, SiThreads, SiTiktok } from "react-icons/si";
import { AtlasAssistant, type AtlasAssistantHandle } from "@/components/portal/AtlasAssistant";
import * as atlasVoice from "@/lib/atlasVoice";
import { FaLinkedin } from "react-icons/fa6";
import { cn } from "@/lib/cn";
import { ProfileMenu } from "@/components/portal/ProfileMenu";
import { optimizableImageUrl } from "@/lib/profileImage";

type Role = "ADMIN" | "MANAGER" | "AGENT";

const COLLAPSE_STORAGE_KEY = "portal-sidebar-collapsed";
// Matches PageHeader's height, so the mobile top bar/drawer line up with the
// desktop sidebar's own logo row at the same height.
export const HEADER_HEIGHT = 74;

type NavSection = "overview" | "team" | "leads" | "sell" | "ops" | "admin" | "outbound" | "socials";

export type NavItem = {
  href: string;
  label: string;
  // Lucide covers every icon this app used before Socials — Socials' own
  // per-platform items need real brand marks (Instagram, TikTok, etc.),
  // which Lucide dropped years ago, so those come from react-icons
  // instead. Both are plain SVG components that take the same className,
  // so NavLeaf renders either one identically.
  icon: LucideIcon | IconType;
  roles: Role[];
  section: NavSection;
  // An uppercase label rendered above this item, whenever it differs from
  // the previous item's (replacing the plain divider NavLinks otherwise
  // draws between sections) — Socials' own nav is the first one deep
  // enough to want labeled groups (Platforms, Content) rather than a bare
  // line; every other section leaves this unset and keeps the old look.
  groupLabel?: string;
  requiresVault?: boolean;
  requiresAgencyDashboard?: boolean;
  requiresRecruitingRadar?: boolean;
  requiresLeaderboard?: boolean;
  // Only the agent's own F90 tab (not the admin one) needs this — it's
  // only ever useful once an admin has actually enrolled them (see
  // User.f90EnrolledAt), unlike the admin tab, which is always there to
  // enroll someone in the first place.
  requiresF90Enrollment?: boolean;
};

// One shared sidebar for the entire platform — Agent Accelerator (leads,
// vault, training) and the Agent Portal (dashboards, book of business, etc.)
// are a single app now, not two navs stitched together.
//
// Grouped into sections (a thin divider renders between each, see NavLinks)
// instead of one flat list — Team Chat and Training sit right after
// Overview rather than buried near the bottom, so a new agent lands on
// training/communication tools immediately below their dashboard.
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/overview",
    label: "Overview",
    icon: Home,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "overview",
  },
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "overview",
  },
  {
    href: "/agency",
    label: "Agency Dashboard",
    icon: Building2,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    requiresAgencyDashboard: true,
    section: "overview",
  },
  {
    href: "/leaderboard",
    label: "Leaderboard",
    icon: Trophy,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    requiresLeaderboard: true,
    section: "overview",
  },
  {
    // Agents log their own day from the Overview page's KPI Tracker
    // button, not the sidebar (see OverviewClient.tsx) — this is the
    // admin-only team-wide rollup across every agent, which needs its own
    // nav entry since there's no agent-style button for admins to find it.
    href: "/admin/kpi-tracker",
    label: "KPI Tracker",
    icon: Gauge,
    roles: ["ADMIN"],
    section: "overview",
  },

  {
    href: "/f90",
    label: "F90 S.O.P.",
    icon: ListChecks,
    roles: ["MANAGER", "AGENT"],
    section: "team",
    requiresF90Enrollment: true,
  },
  {
    href: "/admin/f90",
    label: "F90 S.O.P.",
    icon: ListChecks,
    roles: ["ADMIN"],
    section: "team",
  },
  {
    href: "/agent/training",
    label: "Training",
    icon: GraduationCap,
    roles: ["MANAGER", "AGENT"],
    section: "team",
  },
  {
    href: "/admin/training",
    label: "Training",
    icon: GraduationCap,
    roles: ["ADMIN"],
    section: "team",
  },
  {
    href: "/chat",
    label: "Team Chat",
    icon: MessagesSquare,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "team",
  },
  {
    href: "/calendar",
    label: "Calendar",
    icon: CalendarDays,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "team",
  },

  {
    href: "/agent/dashboard",
    label: "Contacts",
    icon: Users,
    roles: ["MANAGER", "AGENT"],
    section: "leads",
  },
  {
    href: "/agent/vault",
    label: "Vault",
    icon: Archive,
    roles: ["MANAGER", "AGENT"],
    requiresVault: true,
    section: "leads",
  },
  {
    href: "/agent/buy-leads",
    label: "Buy Leads",
    icon: ShoppingCart,
    roles: ["MANAGER", "AGENT"],
    section: "leads",
  },
  {
    href: "/book-of-business",
    label: "Book of Business",
    icon: BookOpen,
    roles: ["MANAGER", "AGENT"],
    section: "leads",
  },
  {
    href: "/admin/leads",
    label: "Leads",
    icon: Users,
    roles: ["ADMIN"],
    section: "leads",
  },
  {
    href: "/admin/leads/vault",
    label: "Vault",
    icon: Archive,
    roles: ["ADMIN"],
    section: "leads",
  },
  {
    href: "/admin/lead-vendors",
    label: "Lead Vendors",
    icon: ShoppingCart,
    roles: ["ADMIN"],
    section: "leads",
  },
  {
    // Consolidates Pipeline Stages, Custom Fields, Tags & Lead Types, and
    // Automations (each formerly its own sidebar item) into one tabbed
    // page — see components/admin/PipelineSettingsClient.tsx.
    href: "/admin/pipeline-settings",
    label: "Pipeline Settings",
    icon: Kanban,
    roles: ["ADMIN"],
    section: "leads",
  },

  {
    href: "/scripts",
    label: "Scripts",
    icon: FileText,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "sell",
  },
  {
    href: "/underwriting-genie",
    label: "Underwriting Genie",
    icon: Stethoscope,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "sell",
  },
  {
    href: "/quoter",
    label: "Quote Tool",
    icon: Quote,
    roles: ["MANAGER", "AGENT"],
    section: "sell",
  },
  {
    href: "/commission-calculator",
    label: "Commission Calculator",
    icon: Calculator,
    roles: ["MANAGER", "AGENT"],
    section: "sell",
  },
  {
    href: "/carrier-resources",
    label: "Carrier Resources",
    icon: Landmark,
    roles: ["MANAGER", "AGENT"],
    section: "sell",
  },
  {
    href: "/admin/carrier-resources",
    label: "Carrier Resources",
    icon: Landmark,
    roles: ["ADMIN"],
    section: "sell",
  },

  {
    href: "/admin/recruiting-radar",
    label: "Recruiting Radar",
    icon: Radar,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    requiresRecruitingRadar: true,
    section: "ops",
  },
  {
    href: "/reports",
    label: "Reports",
    icon: FileBarChart2,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "ops",
  },

  {
    // Covers both the old "Hierarchy" item (still the default tab, so a
    // Manager sees the same single-tab page as before) and the old
    // "Agents" item (an Admin-only second tab) — see
    // components/portal/TeamClient.tsx.
    href: "/hierarchy",
    label: "Team",
    icon: Network,
    roles: ["ADMIN", "MANAGER"],
    section: "admin",
  },
  {
    // Consolidates Carrier Rates and Commission Import into one tabbed
    // page — see components/admin/CommissionsClient.tsx.
    href: "/admin/commissions",
    label: "Commissions",
    icon: Percent,
    roles: ["ADMIN"],
    section: "admin",
  },
  {
    // Consolidates Compliance, Quick Links, and Manager Branding into one
    // tabbed page — see components/admin/AgencySettingsClient.tsx.
    href: "/admin/agency-settings",
    label: "Agency Settings",
    icon: ShieldCheck,
    roles: ["ADMIN"],
    section: "admin",
  },
];

// A completely separate nav list, swapped in for NAV_ITEMS wholesale by the
// Home/Outbound Suite toggle below (not a NavSection folded into the list
// above) — per the user's own screenshots, this is its own standalone view,
// not a new section among the existing ones. One flat "outbound" section,
// so no divider ever renders between these (NavLinks only draws one
// between two items whose section actually differs).
export const OUTBOUND_NAV_ITEMS: NavItem[] = [
  {
    href: "/outbound/overview",
    label: "Overview",
    icon: Home,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "outbound",
    groupLabel: "Overview",
  },
  {
    href: "/outbound/inbox",
    label: "Inbox",
    icon: Inbox,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "outbound",
    groupLabel: "Work",
  },
  {
    href: "/outbound/leads",
    label: "Leads",
    icon: Users,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "outbound",
    groupLabel: "Work",
  },
  {
    href: "/outbound/campaigns",
    label: "Campaigns",
    icon: Megaphone,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "outbound",
    groupLabel: "Campaigns",
  },
  {
    href: "/outbound/ai-agent",
    label: "AI Agent",
    icon: Bot,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "outbound",
    groupLabel: "Campaigns",
  },
  {
    href: "/outbound/manage",
    label: "Manage",
    icon: Settings,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "outbound",
    groupLabel: "Settings",
  },
];

// Same standalone-view treatment as OUTBOUND_NAV_ITEMS above, swapped in
// wholesale by the three-way Home/Outbound Suite/Socials toggle — the
// personal-brand/social-media operator suite (scheduling, connected
// platforms, AI clipping, analytics). Grouped (Platforms/Content) rather
// than flat, per the reference layout the user supplied — see groupLabel
// on NavItem.
export const SOCIALS_PLATFORM_KEYS = ["instagram", "linkedin", "x", "threads", "tiktok"] as const;
export type SocialsPlatformKey = (typeof SOCIALS_PLATFORM_KEYS)[number];

// brandColor drives each platform's own chart/thumbnail accent in
// SocialsAnalyticsDashboard — Instagram/LinkedIn use their real brand
// colors, but X, Threads and TikTok's actual marks are monochrome
// (black/white), so those three get a distinct accent color each instead
// (X's own historical blue, a violet for Threads, TikTok's signature
// red/pink) so all five platforms stay visually distinguishable rather than
// three of them collapsing to the same white line/thumbnail tint.
export const SOCIALS_PLATFORM_META: Record<SocialsPlatformKey, { label: string; icon: IconType; brandColor: string }> = {
  instagram: { label: "Instagram", icon: SiInstagram, brandColor: "#E1306C" },
  linkedin: { label: "LinkedIn", icon: FaLinkedin, brandColor: "#0A66C2" },
  x: { label: "X (Twitter)", icon: SiX, brandColor: "#1D9BF0" },
  threads: { label: "Threads", icon: SiThreads, brandColor: "#8B5CF6" },
  tiktok: { label: "TikTok", icon: SiTiktok, brandColor: "#FE2C55" },
};

// Grouped as "Overview" / "Create" / "Grow", per the reference mockup's
// own sidebar (Main.dc.html et al) — not this app's earlier "Content"/
// "Platforms" grouping. The per-platform pages still exist (the mockup's
// own Analytics page switches platform via in-page pills, already real
// links to /socials/platforms/<key> — see SocialsAnalyticsDashboard),
// they just aren't each their own sidebar entry any more; one "Analytics"
// link covers all of them, same as the mockup's single "Analytics" item.
export const SOCIALS_NAV_ITEMS: NavItem[] = [
  {
    href: "/socials",
    label: "Dashboard",
    icon: Home,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Overview",
  },
  {
    href: "/socials/clips",
    label: "AI Clips Studio",
    icon: Scissors,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Create",
  },
  {
    href: "/socials/composer",
    label: "Composer",
    icon: CalendarClock,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Create",
  },
  {
    href: "/socials/calendar",
    label: "Content Calendar",
    icon: CalendarDays,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Create",
  },
  {
    href: "/socials/quote-bank",
    label: "Quote Bank",
    icon: BookText,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Create",
  },
  {
    href: "/socials/platforms/all",
    label: "Analytics",
    icon: Layers,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Grow",
  },
  {
    href: "/socials/connections",
    label: "Accounts",
    icon: Link2,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Grow",
  },
  // The 11 sections below were added per the user's own reference
  // screenshot of a more full-featured competitor product's sidebar (not
  // one of the original canvas mockups) — each has a full mockup-styled
  // page (see components/portal/socials/Socials*.tsx, one file per
  // section) built on illustrative sample data rather than a real backing
  // feature yet; see PreviewPill.tsx for how those pages flag that.
  {
    href: "/socials/daily-briefing",
    label: "Daily Briefing",
    icon: Newspaper,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Overview",
  },
  {
    href: "/socials/decision-center",
    label: "Decision Center",
    icon: Compass,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Overview",
  },
  {
    href: "/socials/intelligence/audience",
    label: "Audience Intelligence",
    icon: Users,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Intelligence",
  },
  {
    href: "/socials/intelligence/growth",
    label: "Growth Intelligence",
    icon: TrendingUp,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Intelligence",
  },
  {
    href: "/socials/intelligence/competitors",
    label: "Competitors",
    icon: Radar,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Intelligence",
  },
  {
    href: "/socials/scripts",
    label: "Script Library",
    icon: FileText,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Creative",
  },
  {
    href: "/socials/brand-knowledge",
    label: "Brand Knowledge",
    icon: BookOpen,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Creative",
  },
  {
    href: "/socials/ai-war-room",
    label: "AI War Room",
    icon: Swords,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Creative",
  },
  {
    href: "/socials/production",
    label: "Production Command Center",
    icon: Clapperboard,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Production",
  },
  {
    href: "/socials/recording-studio",
    label: "Recording Studio",
    icon: Video,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Production",
  },
  {
    href: "/socials/trial-reels",
    label: "Trial Reel Laboratory",
    icon: FlaskConical,
    roles: ["ADMIN", "MANAGER", "AGENT"],
    section: "socials",
    groupLabel: "Distribution",
  },
];

// "/admin/leads" is a strict prefix of "/admin/leads/vault", so a plain
// startsWith() would light up both nav items whenever Vault is the active
// page. Leads is active for itself and its all/import/assign children, but
// never for /vault.
function isItemActive(pathname: string, href: string) {
  if (href === "/admin/leads") {
    return (
      pathname === href ||
      (pathname.startsWith(`${href}/`) && !pathname.startsWith(`${href}/vault`))
    );
  }
  return pathname.startsWith(href);
}

export type SidebarProfile = {
  name: string;
  profileImageUrl: string | null;
  compLevel: string | null;
  hasVaultAccess?: boolean;
  agencyDashboardEnabled?: boolean;
  recruitingRadarEnabled?: boolean;
  leaderboardEnabled?: boolean;
  f90Enrolled?: boolean;
  // Returned by the same /api/profile fetch below — used by AtlasAssistant
  // (mounted here, next to SidebarSearch) to read the "Good morning"/"Good
  // afternoon" wake greeting in the viewer's own zone, not the server's.
  timeZone?: string | null;
};
type Profile = SidebarProfile;

// Same role/feature-flag gating the sidebar itself applies to NAV_ITEMS/
// OUTBOUND_NAV_ITEMS below — pulled out so the command palette (CommandPalette.tsx)
// filters against the exact same rules instead of a second, driftable copy.
export function filterVisibleItems(
  items: NavItem[],
  role: Role,
  profile: Profile | null,
): NavItem[] {
  return items.filter(
    (item) =>
      item.roles.includes(role) &&
      (!item.requiresVault || profile?.hasVaultAccess) &&
      (!item.requiresAgencyDashboard || profile?.agencyDashboardEnabled) &&
      // Unlike requiresAgencyDashboard (default-on, admin can withdraw it),
      // Recruiting Radar is an admin tool by default — ADMIN always sees it
      // regardless of this flag; it only gates AGENT/MANAGER.
      (!item.requiresRecruitingRadar ||
        role === "ADMIN" ||
        profile?.recruitingRadarEnabled) &&
      // The Leaderboard master switch is agency-wide (not per-agent, unlike
      // the two flags above) — ADMIN always keeps the link so they can
      // reach the page to flip it back on.
      (!item.requiresLeaderboard ||
        role === "ADMIN" ||
        profile?.leaderboardEnabled) &&
      (!item.requiresF90Enrollment || profile?.f90Enrolled),
  );
}

function NavLeaf({
  href,
  label,
  icon: Icon,
  collapsed,
  active,
  showDot,
  badgeCount,
  locked,
  suiteMock,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: LucideIcon | IconType;
  collapsed: boolean;
  active: boolean;
  showDot: boolean;
  // A small unread-count pill (Inbox's own "3") instead of a plain dot —
  // only one nav item uses this today, so it's its own prop rather than a
  // generalized badge system. Takes priority over showDot when both would
  // otherwise apply to the same leaf.
  badgeCount?: number;
  // The outbound suite's own operator tabs (Inbox, Leads, Campaigns, AI
  // Agents, Manage) for a non-admin — Overview is never locked. Matches
  // the reference mockup's own locked nav items (lock icon, inert, not a
  // real link) rather than just a visual dimming — the real server-side
  // gate (OutboundGate) still protects the page itself either way, but
  // this keeps a non-admin from being dropped onto its "coming soon"
  // fallback by clicking what looks like a normal nav item.
  locked?: boolean;
  // Outbound/Social Suite's own look — the mockup's plain `.nav-item`
  // (not uppercase/condensed/metal-highlighted like the rest of the app)
  // — same real href/active/locked/badge behavior underneath, just the
  // mockup's own classes instead of this file's usual Tailwind ones.
  suiteMock?: boolean;
  onNavigate?: () => void;
}) {
  const hasBadge = Boolean(badgeCount && badgeCount > 0);

  if (suiteMock) {
    const mockContent = (
      <>
        <Icon width={16} height={16} />
        {!collapsed && <span className="truncate">{label}</span>}
        {hasBadge && !collapsed && (
          <span
            className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white"
            style={{ fontFamily: "var(--font-body)" }}
          >
            {badgeCount}
          </span>
        )}
        {!hasBadge && showDot && !collapsed && (
          <span className="metal-copper-surface ml-auto h-2 w-2 shrink-0 rounded-full" />
        )}
        {locked && !collapsed && <Lock className="lock-icon" width={12} height={12} />}
      </>
    );
    if (locked) {
      return (
        <span
          aria-disabled="true"
          title={collapsed ? `${label} (admin only)` : "Admin only"}
          className="nav-item locked"
          style={collapsed ? { justifyContent: "center", padding: "9px 0" } : undefined}
        >
          {mockContent}
        </span>
      );
    }
    return (
      <Link
        href={href}
        title={collapsed ? label : undefined}
        onClick={onNavigate}
        className={cn("nav-item", active && "active")}
        style={collapsed ? { justifyContent: "center", padding: "9px 0" } : undefined}
      >
        {mockContent}
      </Link>
    );
  }

  const content = (
    <>
      <span className="relative shrink-0">
        <Icon className="h-4.5 w-4.5" />
        {hasBadge && collapsed && (
          <span className="absolute -top-1.5 -right-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-red-600 px-0.5 text-[9px] font-bold text-white ring-2 ring-surface">
            {badgeCount}
          </span>
        )}
        {!hasBadge && showDot && collapsed && (
          <span className="metal-copper-surface absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-surface" />
        )}
      </span>
      {!collapsed && <span className="truncate">{label}</span>}
      {hasBadge && !collapsed && (
        <span className="ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold text-white">
          {badgeCount}
        </span>
      )}
      {!hasBadge && showDot && !collapsed && (
        <span className="metal-copper-surface ml-auto h-2 w-2 shrink-0 rounded-full" />
      )}
      {locked && !collapsed && <Lock className="ml-auto h-3 w-3 shrink-0 text-muted/60" />}
    </>
  );
  if (locked) {
    return (
      <span
        aria-disabled="true"
        title={collapsed ? `${label} (admin only)` : "Admin only"}
        className={cn(
          "font-condensed relative flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-bold tracking-[0.05em] text-muted/50 uppercase",
          collapsed && "justify-center px-0",
        )}
      >
        {content}
      </span>
    );
  }
  return (
    <Link
      href={href}
      title={collapsed ? label : undefined}
      onClick={onNavigate}
      className={cn(
        "font-condensed relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-bold tracking-[0.05em] uppercase transition-all duration-200",
        collapsed && "justify-center px-0",
        active
          ? "metal-copper-surface text-black shadow-md"
          : "text-muted hover:bg-copper-gradient-08 hover:text-[var(--copper-metal)] hover:glow-copper-gradient",
      )}
    >
      {content}
    </Link>
  );
}

export type RemoteResultType = "lead" | "carrier" | "training" | "vendor";
export type RemoteResult = {
  type: RemoteResultType;
  id: string;
  title: string;
  subtitle?: string;
  href: string;
};

export const REMOTE_ICON: Record<RemoteResultType, LucideIcon> = {
  lead: Users,
  carrier: Landmark,
  training: GraduationCap,
  vendor: ShoppingCart,
};
export const REMOTE_LABEL: Record<RemoteResultType, string> = {
  lead: "Leads",
  carrier: "Carriers",
  training: "Training",
  vendor: "Lead Vendors",
};
export const REMOTE_ORDER: RemoteResultType[] = [
  "lead",
  "carrier",
  "training",
  "vendor",
];

function SidebarSearch({
  value,
  onChange,
  navItems,
  onAskAi,
}: {
  value: string;
  onChange: (v: string) => void;
  // Full role-filtered nav list (not the already-filtered one rendered
  // below) — the dropdown does its own "Pages" match independently of the
  // existing inline nav filter, which keeps working exactly as it did.
  navItems: NavItem[];
  // Hands a typed query off to the merged AtlasAssistant panel (see
  // Sidebar's own render below) — "Search Everything" and "Ask A.T.L.A.S."
  // used to be two separate controls; this is the one seam between them
  // now that they're a single "Ask AI Anything" bar.
  onAskAi: (question: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [remoteResults, setRemoteResults] = useState<RemoteResult[]>([]);
  const [loading, setLoading] = useState(false);

  // The bar's mic button drives the same module-level "Hey Atlas" hands-free
  // voice mode as the Overview page's HUD widget (AtlasHudWidget.tsx) and
  // the Atlas panel's own Ear toggle — not one-shot dictation into this
  // text field. A click both turns hands-free on (if it wasn't already) and
  // immediately opens a conversation via triggerWakeManually(), the same
  // call the real wake word fires, then it stays "always on" (persisted
  // across reloads) until clicked again. Reusing atlasVoice directly here,
  // not through the AtlasAssistant ref, since hands-free is a standalone
  // module-level singleton that doesn't need the panel to be mounted yet.
  const voiceStatus = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getStatus,
    () => "off" as atlasVoice.VoiceStatus,
  );
  const conversationActive = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getConversationActive,
    () => false,
  );
  const handsFreeOn = voiceStatus !== "off" && voiceStatus !== "unsupported";
  // "standby" + conversationActive is still actively listening — Atlas just
  // isn't mid-command — same distinction AtlasHudWidget's own ring makes.
  const voiceActive =
    voiceStatus === "capturing" ||
    voiceStatus === "speaking" ||
    (voiceStatus === "standby" && conversationActive);

  function toggleHandsFree() {
    if (handsFreeOn) {
      atlasVoice.disableHandsFree();
      return;
    }
    atlasVoice.enableHandsFree();
    atlasVoice.triggerWakeManually();
  }

  // ⌘K/Ctrl+K opens the global command palette instead (CommandPalette.tsx,
  // which calls this same /api/portal/global-search endpoint) — this inline
  // box is still here and still reachable by clicking it directly.

  // Real cross-platform search (leads/contacts, carriers, training, lead
  // vendors) — debounced so it's not firing on every keystroke. The
  // existing nav-item filter below stays instant/local, untouched.
  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRemoteResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/portal/global-search?q=${encodeURIComponent(q)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => setRemoteResults(data?.results ?? []))
        .catch(() => setRemoteResults([]))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      )
        setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  const trimmed = value.trim();
  const pageMatches = trimmed
    ? navItems.filter((item) =>
        item.label.toLowerCase().includes(trimmed.toLowerCase()),
      )
    : [];
  const topHref = pageMatches[0]?.href ?? remoteResults[0]?.href;
  const hasAnyMatch = pageMatches.length > 0 || remoteResults.length > 0;

  function go(href: string) {
    setOpen(false);
    onChange("");
    router.push(href);
  }

  function askAi() {
    if (!trimmed) return;
    setOpen(false);
    onChange("");
    onAskAi(trimmed);
  }

  return (
    <div
      ref={containerRef}
      data-tour="sidebar-search"
      className="relative mb-3 px-0.5"
    >
      <span className="pointer-events-none absolute top-1/2 left-3.5 h-2 w-2 -translate-y-1/2 animate-pulse rounded-full bg-green shadow-[0_0_6px_1.5px_rgba(39,174,96,0.45)]" />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => trimmed.length > 0 && setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            inputRef.current?.blur();
          } else if (e.key === "Enter") {
            e.preventDefault();
            // A page/record match wins on a bare Enter — askAi() is still
            // one click away below for someone who wants Atlas's answer
            // instead of the top match. No match at all falls through to
            // Atlas automatically, instead of Enter doing nothing.
            if (topHref) go(topHref);
            else askAi();
          }
        }}
        placeholder="Ask AI anything"
        className="w-full rounded-full border border-border bg-input-bg py-2.5 pr-16 pl-9 text-sm font-semibold text-foreground placeholder:text-foreground placeholder:font-semibold focus:border-copper-dim-gradient focus:outline-none"
      />
      <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
        <button
          type="button"
          onClick={toggleHandsFree}
          aria-label={
            handsFreeOn
              ? "Turn off always-on voice with Atlas"
              : "Turn on always-on voice — talk to Atlas any time, no need to type"
          }
          title={
            handsFreeOn
              ? "Always-on voice is on — click to turn off"
              : "Turn on always-on voice, or just say “Hey Atlas”"
          }
          className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
            voiceActive
              ? "bg-green/15 text-green"
              : handsFreeOn
                ? "text-green hover:bg-green/10"
                : "text-muted hover:bg-copper-gradient-08 hover:text-copper"
          }`}
        >
          <Mic className={`h-3.5 w-3.5 ${voiceActive ? "animate-pulse" : ""}`} />
        </button>
        <kbd className="pointer-events-none rounded border border-border px-1 py-0.5 text-[10px] text-muted">
          ⌘A
        </kbd>
      </div>

      {open && trimmed.length > 0 && (
        <div className="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-96 overflow-y-auto rounded-[10px] border border-border bg-surface p-2 shadow-lg">
          {pageMatches.length > 0 && (
            <div className="mb-1.5">
              <p className="px-2 pb-1 text-[10px] font-bold tracking-[0.1em] text-muted uppercase">
                Pages
              </p>
              {pageMatches.slice(0, 5).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    type="button"
                    key={item.href}
                    onClick={() => go(item.href)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-foreground hover:bg-copper-gradient-08"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {REMOTE_ORDER.map((type) => {
            const group = remoteResults.filter((r) => r.type === type);
            if (group.length === 0) return null;
            const Icon = REMOTE_ICON[type];
            return (
              <div key={type} className="mb-1.5">
                <p className="px-2 pb-1 text-[10px] font-bold tracking-[0.1em] text-muted uppercase">
                  {REMOTE_LABEL[type]}
                </p>
                {group.map((r) => (
                  <button
                    type="button"
                    key={`${r.type}-${r.id}`}
                    onClick={() => go(r.href)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-copper-gradient-08"
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-foreground">
                        {r.title}
                      </span>
                      {r.subtitle && (
                        <span className="block truncate text-[11px] text-muted">
                          {r.subtitle}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            );
          })}

          {loading && (
            <p className="px-2 py-1.5 text-[11px] text-muted">Searching...</p>
          )}
          {!loading && !hasAnyMatch && trimmed.length >= 2 && (
            <p className="px-2 py-1.5 text-[11px] text-muted">No matches.</p>
          )}

          {/* Always offered, match or no match — this is the merge point
              between the instant page/record search above and the real
              A.T.L.A.S. conversation (see Sidebar's AtlasAssistant). */}
          <div className={hasAnyMatch || loading ? "mt-1.5 border-t border-border pt-1.5" : ""}>
            <button
              type="button"
              onClick={askAi}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-foreground hover:bg-copper-gradient-08"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-copper" />
              <span className="truncate">
                Ask A.T.L.A.S.: <span className="metal-copper-text font-semibold">“{trimmed}”</span>
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

type SuiteMode = "home" | "outbound" | "socials";

const SUITE_ROUTES: Record<SuiteMode, string> = {
  home: "/overview",
  outbound: "/outbound/overview",
  socials: "/socials",
};

// Swaps the entire nav list below it between the normal app, the Outbound
// Suite, and the Socials (personal-brand/social-media) suite — each a
// standalone view per the user's own screenshots, not a section folded
// into the existing list. Active state is derived from the current path
// rather than its own persisted toggle state, so it never drifts out of
// sync with whichever list is actually on screen.
function SuiteToggle({
  active,
  collapsed,
  outboundLocked,
  socialsLocked,
  suiteMock,
  onNavigate,
}: {
  active: SuiteMode;
  collapsed: boolean;
  // Both suites' own toggle segment are unlocked for every role now —
  // Outbound Suite's Overview tab is open to everyone, with only its
  // operator tabs (Inbox, Leads, Campaigns, AI Agents, Manage) locked
  // individually in the nav list below (see NavLinks' own `locked` calc),
  // same as Socials always was. Kept as a prop (always false today, not
  // deleted) since the toggle's own lock treatment is still real,
  // reusable UI if a suite ever needs to be fully locked again. "Home" is
  // never locked either way.
  outboundLocked: boolean;
  socialsLocked: boolean;
  // Outbound/Social Suite's own look — see NavLeaf.
  suiteMock?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const LOCKED: Record<SuiteMode, boolean> = { home: false, outbound: outboundLocked, socials: socialsLocked };
  function go(mode: SuiteMode) {
    if (LOCKED[mode]) return;
    router.push(SUITE_ROUTES[mode]);
    onNavigate?.();
  }

  if (collapsed) {
    return (
      <div className="mb-2 flex flex-col items-center gap-1">
        <button
          type="button"
          title="Home"
          aria-label="Home"
          onClick={() => go("home")}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            active === "home"
              ? "bg-copper-gradient-12 text-white"
              : "text-copper hover:bg-copper-gradient-08",
          )}
        >
          <Home className="h-4 w-4" />
        </button>
        <button
          type="button"
          title={outboundLocked ? "Outbound Suite (admin only)" : "Outbound Suite"}
          aria-label="Outbound Suite"
          aria-disabled={outboundLocked}
          onClick={() => go("outbound")}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            outboundLocked
              ? "cursor-not-allowed text-muted/50"
              : active === "outbound"
                ? "bg-copper-gradient-12 text-white"
                : "text-copper hover:bg-copper-gradient-08",
          )}
        >
          {outboundLocked ? <Lock className="h-3.5 w-3.5" /> : <Megaphone className="h-4 w-4" />}
        </button>
        <button
          type="button"
          title={socialsLocked ? "Socials (admin only)" : "Socials"}
          aria-label="Socials"
          aria-disabled={socialsLocked}
          onClick={() => go("socials")}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
            socialsLocked
              ? "cursor-not-allowed text-muted/50"
              : active === "socials"
                ? "bg-copper-gradient-12 text-white"
                : "text-copper hover:bg-copper-gradient-08",
          )}
        >
          {socialsLocked ? <Lock className="h-3.5 w-3.5" /> : <Share2 className="h-4 w-4" />}
        </button>
        <div className="mx-1 mt-1 w-full border-t border-sidebar-divider" />
      </div>
    );
  }

  if (suiteMock) {
    return (
      <div data-testid="suite-toggle" className="suite-toggle">
        <button type="button" className={cn("suite-toggle-btn", active === "home" && "active")} onClick={() => go("home")}>
          Home
        </button>
        <button
          type="button"
          title={outboundLocked ? "Admin only" : undefined}
          aria-disabled={outboundLocked}
          onClick={() => go("outbound")}
          className={cn("suite-toggle-btn", active === "outbound" && "active")}
          style={outboundLocked ? { cursor: "not-allowed", opacity: 0.5 } : undefined}
        >
          {outboundLocked ? <Lock width={11} height={11} /> : <Megaphone width={11} height={11} />}
          Outbound Suite
        </button>
        <button
          type="button"
          title={socialsLocked ? "Admin only" : undefined}
          aria-disabled={socialsLocked}
          onClick={() => go("socials")}
          className={cn("suite-toggle-btn", active === "socials" && "active")}
          style={socialsLocked ? { cursor: "not-allowed", opacity: 0.5 } : undefined}
        >
          {socialsLocked ? <Lock width={11} height={11} /> : <Share2 width={11} height={11} />}
          Socials
        </button>
      </div>
    );
  }

  // Same rounded-lg shape as the search box right below it (not a fully
  // rounded pill), and the same hazed-copper tint NavLeaf's own active
  // state uses below in the list — not a solid fill — so the toggle reads
  // as part of this sidebar's visual language rather than a bright,
  // separate control. White (not copper) text on the active segment keeps
  // the selected label readable against that tint; every unselected segment
  // is plain copper text, not muted gray, so the toggle itself reads as
  // copper-branded chrome at a glance. Matched to the search box's own
  // footprint (py-1.5 input, zero wrapper padding, 13px text) by mirroring
  // that same structure here instead of guessing at Tailwind spacing
  // steps — this toggle's border sits directly against its buttons' own
  // padding, exactly like the search input's border sits against its own,
  // so the two produce the same total height.
  return (
    <div
      data-testid="suite-toggle"
      className="mb-3 flex gap-0.5 rounded-lg border border-border bg-input-bg p-0.5"
    >
      <button
        type="button"
        onClick={() => go("home")}
        className={cn(
          "flex-1 rounded-md py-1 text-[11px] font-semibold transition-colors",
          active === "home" ? "bg-copper-gradient-12 text-white" : "text-copper hover:text-[var(--copper-metal-hi)]",
        )}
      >
        Home
      </button>
      <button
        type="button"
        title={outboundLocked ? "Admin only" : undefined}
        aria-disabled={outboundLocked}
        onClick={() => go("outbound")}
        className={cn(
          "flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition-colors",
          outboundLocked
            ? "cursor-not-allowed text-muted/50"
            : active === "outbound"
              ? "bg-copper-gradient-12 text-white"
              : "text-copper hover:text-[var(--copper-metal-hi)]",
        )}
      >
        {outboundLocked && <Lock className="h-2.5 w-2.5" />}
        Outbound Suite
      </button>
      <button
        type="button"
        title={socialsLocked ? "Admin only" : undefined}
        aria-disabled={socialsLocked}
        onClick={() => go("socials")}
        className={cn(
          "flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition-colors",
          socialsLocked
            ? "cursor-not-allowed text-muted/50"
            : active === "socials"
              ? "bg-copper-gradient-12 text-white"
              : "text-copper hover:text-[var(--copper-metal-hi)]",
        )}
      >
        {socialsLocked && <Lock className="h-2.5 w-2.5" />}
        Socials
      </button>
    </div>
  );
}

function NavLinks({
  items,
  pathname,
  collapsed,
  role,
  onNavigate,
  chatUnread,
  outboundInboxUnreadCount,
  suiteMock,
}: {
  items: NavItem[];
  pathname: string;
  collapsed: boolean;
  // Only needed to compute the outbound suite's per-tab lock below —
  // Overview stays unlocked for everyone, the other 5 are admin-only.
  role: Role;
  onNavigate?: () => void;
  chatUnread?: boolean;
  outboundInboxUnreadCount?: number;
  // Outbound/Social Suite's own look — see NavLeaf. Also changes how
  // items group: the mockup wraps each groupLabel's items in their own
  // `.nav-group` (label + items together), rather than this file's usual
  // flat list with an occasional divider/header floated above it.
  suiteMock?: boolean;
}) {
  function leafFor(item: NavItem) {
    const active = isItemActive(pathname, item.href);
    const showDot = Boolean(item.href === "/chat" && chatUnread && !active);
    const badgeCount = item.href === "/outbound/inbox" && !active ? outboundInboxUnreadCount : undefined;
    const locked = item.section === "outbound" && item.href !== "/outbound/overview" && role !== "ADMIN";
    return (
      <NavLeaf
        key={item.href}
        href={item.href}
        label={item.label}
        icon={item.icon}
        collapsed={collapsed}
        active={active}
        showDot={showDot}
        badgeCount={badgeCount}
        locked={locked}
        suiteMock={suiteMock}
        onNavigate={onNavigate}
      />
    );
  }

  if (suiteMock) {
    const groups: { label: string | undefined; items: NavItem[] }[] = [];
    for (const item of items) {
      const last = groups[groups.length - 1];
      if (last && last.label === item.groupLabel) last.items.push(item);
      else groups.push({ label: item.groupLabel, items: [item] });
    }
    return (
      <>
        {groups.map((group, i) => (
          <div className="nav-group" key={i}>
            {group.label && !collapsed && <div className="nav-label">{group.label}</div>}
            {group.items.map(leafFor)}
          </div>
        ))}
      </>
    );
  }

  return (
    <>
      {items.map((item, index) => {
        const prevItem = index > 0 ? items[index - 1] : undefined;
        const groupChanged = item.groupLabel !== prevItem?.groupLabel;
        // An item with its own groupLabel gets an uppercase header instead
        // of a plain divider line (Socials' Platforms/Content groups); an
        // item with none keeps the old plain-divider-on-section-change
        // look every other suite already has.
        const showGroupLabel = Boolean(item.groupLabel) && groupChanged;
        const showDivider = index > 0 && (item.groupLabel ? groupChanged : item.section !== prevItem?.section);
        return (
          <div key={item.href}>
            {showDivider && (
              <div className="mx-1 my-1 border-t border-sidebar-divider" />
            )}
            {showGroupLabel && !collapsed && (
              <div className="mt-2 mb-1 px-3 font-condensed text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
                {item.groupLabel}
              </div>
            )}
            {leafFor(item)}
          </div>
        );
      })}
    </>
  );
}

function SidebarFooter({
  collapsed,
  profile,
  name,
  role,
  onNavigate,
}: {
  collapsed: boolean;
  profile: Profile | null;
  name: string;
  role: Role;
  onNavigate?: () => void;
}) {
  return (
    <div className="shrink-0 border-t border-border px-2.5 py-3">
      <ProfileMenu
        profile={profile}
        name={name}
        role={role}
        collapsed={collapsed}
        showTour={role !== "ADMIN"}
        onNavigate={onNavigate}
      />
    </div>
  );
}

export function Sidebar({
  role,
  name,
  mobileOpen,
  onCloseMobile,
  initialProfile = null,
  logoUrl = null,
}: {
  role: Role;
  name: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  // Fetched server-side in the portal layout and passed straight through
  // AppShell, so the nav list's feature-gated items (Vault, Agency
  // Dashboard, Recruiting Radar, Leaderboard) are already correct on the
  // very first paint — without this, `profile` would start null on every
  // single page load (client and server can't agree on anything read
  // client-only, so starting non-null here would be a hydration mismatch)
  // and those items would pop into the list a beat later once the
  // useEffect fetch below resolves, visibly reflowing every row under
  // them. The effect still runs after mount to pick up any change made
  // elsewhere in the same session (e.g. an admin flips a flag on Profile),
  // this just removes the guaranteed flash on every load.
  initialProfile?: Profile | null;
  // Resolved server-side (see lib/branding.ts) from the viewer's nearest
  // branded manager ancestor, if any — null (the common case) keeps the
  // three logo spots below exactly as they were. Guarded through
  // optimizableImageUrl before being handed to next/image, same as every
  // other admin/user-uploaded Blob URL in this app.
  logoUrl?: string | null;
}) {
  const customLogoUrl = optimizableImageUrl(logoUrl);
  const pathname = usePathname();
  // Starts false (matching SSR, which has no access to localStorage) and
  // syncs from persisted state right after mount — an effect+setState is
  // unavoidable here since the real value can only be read client-side.
  const [collapsed, setCollapsed] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [chatUnread, setChatUnread] = useState(false);
  const [outboundInboxUnreadCount, setOutboundInboxUnreadCount] = useState(0);
  const [search, setSearch] = useState("");
  // Two instances (mobile drawer vs. desktop) rather than one shared ref —
  // the drawer unmounts/remounts with mobileOpen, so a single ref would go
  // stale under whichever instance isn't currently in the DOM.
  const atlasRefMobile = useRef<AtlasAssistantHandle>(null);
  const atlasRefDesktop = useRef<AtlasAssistantHandle>(null);
  const firstName = name.split(" ")[0] || name;

  useEffect(() => {
    if (localStorage.getItem(COLLAPSE_STORAGE_KEY) === "true") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(true);
    }

    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data?.profile && setProfile(data.profile));
  }, []);

  useEffect(() => {
    function load() {
      fetch("/api/portal/chat/channels")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.channels)
            setChatUnread(
              data.channels.some((c: { unread: boolean }) => c.unread),
            );
        })
        .catch(() => {});
    }
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    // Outbound Suite is admin-only (see SuiteToggle's own locked prop) —
    // no point polling an endpoint every non-admin role gets a 403 from.
    if (role !== "ADMIN") return;
    function load() {
      fetch("/api/agent/outbound/threads")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.threads)
            setOutboundInboxUnreadCount(
              data.threads.filter((t: { awaitingReply: boolean }) => t.awaitingReply).length,
            );
        })
        .catch(() => {});
    }
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [role]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
      return next;
    });
  }

  const suiteActive: SuiteMode = pathname.startsWith("/outbound")
    ? "outbound"
    : pathname.startsWith("/socials")
      ? "socials"
      : "home";
  // Outbound/Social Suite's own look (see NavLeaf/NavLinks/SuiteToggle) —
  // real Home keeps the rest of this file's usual Tailwind-styled nav
  // completely untouched.
  const suiteMock = suiteActive !== "home";
  const suiteLogoSrc =
    suiteActive === "outbound"
      ? "/suite-logos/outbound-suite-logo.png"
      : suiteActive === "socials"
        ? "/suite-logos/social-suite-logo.png"
        : null;
  const activeNavItems =
    suiteActive === "outbound" ? OUTBOUND_NAV_ITEMS : suiteActive === "socials" ? SOCIALS_NAV_ITEMS : NAV_ITEMS;

  const items = filterVisibleItems(activeNavItems, role, profile);

  const query = search.trim().toLowerCase();
  const visibleItems = query
    ? items.filter((item) => item.label.toLowerCase().includes(query))
    : items;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Mobile drawer — an overlay, not a layout column, so it never
          competes with page content for width. It sits above PageHeader's
          mobile-only top bar (higher z-index), fully covering it while
          open, so the drawer carries its own logo rather than relying on
          the (now-hidden) top bar's. */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[80vw] flex-col bg-gradient-to-b from-surface to-background transition-transform duration-300 ease-out lg:hidden",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div
          className="flex shrink-0 items-center justify-between pr-3 pl-7"
          style={{ height: HEADER_HEIGHT }}
        >
          {/* A plain <a>, not Link — this is the app's "reboot to home"
              button, so it should force a real page load (replaying the
              boot-animation loader in the root layout) rather than a
              client-side route swap. */}
          <a
            href="/overview"
            className="block shrink-0"
            onClick={onCloseMobile}
          >
            {suiteLogoSrc ? (
              <Image src={suiteLogoSrc} alt="Tier 1 Financial" width={411} height={147} className="h-14 w-auto" priority />
            ) : customLogoUrl ? (
              // A manager's branded logo is an arbitrary uploaded image, not
              // a fixed-aspect-ratio asset like the stock mark below — a
              // plain <img> (same pattern as TrainingPanel's uploads) lets
              // the browser size it from its own real dimensions instead of
              // next/image's required width/height stretching it to match.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={customLogoUrl} alt="" className="h-16 w-auto object-contain" />
            ) : (
              <Image
                // Holiday-only swap through Jan 1 — see the scheduled revert
                // task. Sized up from the normal wordmark's h-12 since the
                // Santa hat eats into the file's own aspect ratio, which
                // would otherwise render this noticeably narrower.
                src="/tier1-logo-holiday.png"
                alt="Tier 1 Financial"
                width={1560}
                height={558}
                className="h-16 w-auto"
                priority
              />
            )}
          </a>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close menu"
            className="text-muted transition-colors hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="metal-copper-line h-0.5 shrink-0" />
        <nav className={cn("flex flex-1 flex-col overflow-y-auto px-2.5 py-4", suiteMock && "suite-mock")}>
          <SidebarSearch
            value={search}
            onChange={setSearch}
            navItems={items}
            onAskAi={(q) => atlasRefMobile.current?.ask(q)}
          />
          <AtlasAssistant ref={atlasRefMobile} firstName={firstName} timeZone={profile?.timeZone} />
          <SuiteToggle
            active={suiteActive}
            collapsed={false}
            outboundLocked={false}
            socialsLocked={false}
            suiteMock={suiteMock}
            onNavigate={onCloseMobile}
          />
          <div className={cn("flex flex-col gap-1", suiteMock && "gap-5")}>
            <NavLinks
              items={visibleItems}
              pathname={pathname}
              collapsed={false}
              role={role}
              onNavigate={onCloseMobile}
              chatUnread={chatUnread}
              outboundInboxUnreadCount={outboundInboxUnreadCount}
              suiteMock={suiteMock}
            />
          </div>
        </nav>
        <SidebarFooter
          collapsed={false}
          profile={profile}
          name={name}
          role={role}
          onNavigate={onCloseMobile}
        />
      </aside>

      {/* Desktop sidebar — a real layout column, collapsible via the chevron. */}
      <aside
        data-tour-ui="sidebar"
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col bg-background transition-all duration-300 ease-out lg:flex",
          // Base = always bordered, same as the rest of this file's
          // desktop-browser-only gating for the overlay-card layout (see
          // AppShell) — a phone-width screen or the installed web app
          // keeps this border, since main there is still the original
          // full-bleed layout it exists to line up against.
          "border-r border-white/[0.06]",
          "lg:[@media_not_(display-mode:standalone)]:border-r-0",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        <div
          className={cn(
            "flex shrink-0 items-center",
            collapsed ? "justify-center px-4" : "justify-between pr-3 pl-7",
          )}
          style={{ height: HEADER_HEIGHT }}
        >
          <Link href="/overview" className="block shrink-0">
            {suiteLogoSrc && !collapsed ? (
              <Image src={suiteLogoSrc} alt="Tier 1 Financial" width={411} height={147} className="h-14 w-auto" priority />
            ) : customLogoUrl && collapsed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={customLogoUrl} alt="" className="h-auto max-h-10 w-10 object-contain" />
            ) : customLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={customLogoUrl} alt="" className="h-16 w-auto object-contain" />
            ) : collapsed ? (
              <Image
                // Holiday-only swap through Jan 1 — see the scheduled
                // revert task. Same 950x1112 canvas/className as the
                // normal mark, so no size adjustment is needed here.
                src="/tier1-mark-collapsed-holiday.png"
                alt="Tier 1 Financial"
                width={950}
                height={1112}
                className="h-auto w-10"
                priority
              />
            ) : (
              <Image
                // Holiday-only swap through Jan 1 — see the scheduled revert
                // task. Sized up from the normal wordmark's h-12 since the
                // Santa hat eats into the file's own aspect ratio, which
                // would otherwise render this noticeably narrower.
                src="/tier1-logo-holiday.png"
                alt="Tier 1 Financial"
                width={1560}
                height={558}
                className="h-16 w-auto"
                priority
              />
            )}
          </Link>
          {!collapsed && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Collapse sidebar"
                className="text-muted transition-colors hover:text-foreground"
              >
                <ChevronsLeft className="h-4.5 w-4.5" />
              </button>
            </div>
          )}
        </div>
        {/* A separate bar right after the fixed-height header row, not a
            border on it — matches HeaderDivider's own placement exactly
            (a 2px bar starting at top: HEADER_HEIGHT), so the two lines
            land pixel-aligned instead of a border-box border sitting 2px
            higher, inside the row itself. Dropped in the overlay-card
            layout: main's own line is confined inside that card now, with
            nothing at this same height in the sidebar to line up with.
            Always rendered, same media-gated hide as the border above it —
            never actually dropped on a phone-width screen or inside the
            installed web app, where this sidebar's line is always what
            lines up with main's. */}
        <div
          className={cn(
            "metal-copper-line h-0.5 shrink-0",
            "lg:[@media_not_(display-mode:standalone)]:hidden",
          )}
        />

        {collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Expand sidebar"
            className="flex shrink-0 items-center justify-center border-b border-border py-2 text-muted transition-colors hover:text-foreground"
          >
            <ChevronsRight className="h-4.5 w-4.5" />
          </button>
        )}

        <nav className={cn("flex flex-1 flex-col overflow-y-auto px-2.5 py-4", suiteMock && "suite-mock")}>
          {!collapsed && (
            <>
              <SidebarSearch
                value={search}
                onChange={setSearch}
                navItems={items}
                onAskAi={(q) => atlasRefDesktop.current?.ask(q)}
              />
              <AtlasAssistant ref={atlasRefDesktop} firstName={firstName} timeZone={profile?.timeZone} />
            </>
          )}
          <SuiteToggle
            active={suiteActive}
            collapsed={collapsed}
            outboundLocked={false}
            socialsLocked={false}
            suiteMock={suiteMock}
          />
          <div className={cn("flex flex-col gap-1", suiteMock && !collapsed && "gap-5")}>
            <NavLinks
              items={collapsed ? items : visibleItems}
              pathname={pathname}
              collapsed={collapsed}
              role={role}
              chatUnread={chatUnread}
              outboundInboxUnreadCount={outboundInboxUnreadCount}
              suiteMock={suiteMock}
            />
          </div>
        </nav>

        <SidebarFooter
          collapsed={collapsed}
          profile={profile}
          name={name}
          role={role}
        />
      </aside>
    </>
  );
}
