"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar, type SidebarProfile } from "@/components/portal/Sidebar";
import { CommandPalette } from "@/components/portal/CommandPalette";
import { PageHeader } from "@/components/portal/PageHeader";
import { HeaderDivider } from "@/components/portal/HeaderDivider";
import { TopBarActions } from "@/components/portal/TopBarActions";
import { ContentContainer } from "@/components/portal/ContentContainer";
import { NotificationToaster } from "@/components/portal/NotificationToaster";
import { SoundEffects } from "@/components/portal/SoundEffects";
import { TourProvider } from "@/components/tour/TourProvider";
import { TourOverlay } from "@/components/tour/TourOverlay";
import { CardLayoutProvider } from "@/lib/cardLayoutContext";
import { isFullBleedRoute } from "@/lib/fullBleedRoutes";
import { isF90Route } from "@/lib/f90Routes";
import { cn } from "@/lib/cn";
import { brandingColorsToCssVars } from "@/lib/brandingColor";
import type { EffectiveBranding } from "@/lib/branding";

type Role = "ADMIN" | "MANAGER" | "AGENT";

/** Shared shell for every authenticated area (Portal, Agent, Admin) — one
 * copy of the sidebar + main content frame instead of three near-identical
 * layout files, so a shell-level fix (like the header divider below) only
 * needs to happen once. */
export function AppShell({
  role,
  name,
  initialSidebarProfile,
  branding = null,
  children,
}: {
  role: Role;
  name: string;
  // Fetched server-side (see app/(portal)/layout.tsx) and passed straight
  // through to Sidebar — see its own prop doc for why this needs to come
  // from the server instead of Sidebar's own client-side fetch alone.
  initialSidebarProfile?: SidebarProfile | null;
  // Fetched server-side in each of the three portal layouts (see
  // lib/branding.ts's getEffectiveBranding) — null for the vast majority of
  // users, whose view must stay pixel-identical to today. When present,
  // `colors` is applied as inline CSS custom properties on this shell's own
  // root element below, re-coloring every --copper*-driven button/badge/
  // border/glow inside it at once without touching any individual
  // component, and `logoUrl` is threaded down to Sidebar/PageHeader to swap
  // just the logo image.
  branding?: EffectiveBranding | null;
  children: React.ReactNode;
}) {
  // Lives here (not inside Sidebar) because PageHeader's mobile menu button
  // needs to open the same drawer Sidebar renders.
  const [mobileOpen, setMobileOpen] = useState(false);

  // The guided tour is a Manager/Agent onboarding feature — Admin never
  // sees it (no header button, no auto-start, no "Take the Platform Tour"
  // button on their Profile page), not just a filtered-down version of it,
  // so TourProvider/TourOverlay aren't even mounted for that role.
  const showTour = role !== "ADMIN";

  // The overlay-card page shell — a rounded, shadowed, slightly inset card
  // instead of a full-bleed column, with the sidebar dropping its own
  // border/copper-line to match (see Sidebar.tsx) — used to be an
  // admin-only agency-wide beta toggle (Profile page); it's now just how
  // this app always renders, so what was a runtime flag everywhere below
  // is simply "true". Desktop-browser-only by design: a phone-width
  // screen, or the installed "Add to Home Screen" web app at any width,
  // always gets the original full-bleed layout — see the `lg` + `not
  // (display-mode: standalone)` media variant on main's own className
  // below, which is what actually enforces that. Both the card and the
  // sidebar/page behind it are built from theme CSS variables
  // (--overlay-card-surface/--background/--border — see globals.css), so
  // the card reads as a clearly different shade from the matching
  // sidebar/page color behind it in dark, light, and green alike, rather
  // than needing its own per-theme logic here.
  const pathname = usePathname();
  // Scripts/Commission Calculator still get the same card frame as every
  // other page — border, rounded corners, the same floating inset — but
  // not the card's own internal content padding: EmbeddedTool fills flush
  // to the card's edges instead (reading that via CardLayoutProvider
  // below).
  const showCardPadding = !isFullBleedRoute(pathname);

  // Outbound Suite and Social Suite are meant to look identical to their
  // reference mockups (reskinned content-wise via suite-mockup.css, see
  // each of their own page components) — including their own exact
  // card-haze values, not this app's own tuned-for-everything-else
  // --page-glow. Same override mechanism branding colors already use
  // below (inline CSS vars on the shell's root), just route-gated instead
  // of viewer-gated.
  const isSuiteMockRoute = pathname.startsWith("/outbound") || pathname.startsWith("/socials");
  const suiteMockVars = isSuiteMockRoute
    ? {
        "--overlay-card-surface": "rgba(24, 24, 24, 0.82)",
        "--page-glow":
          "radial-gradient(900px 500px at 85% -10%, rgba(198, 109, 53, 0.22), transparent 60%), radial-gradient(700px 480px at 100% 30%, rgba(241, 140, 65, 0.13), transparent 60%)",
      }
    : undefined;

  const mainContent = (
    <>
      <PageHeader onOpenMenu={() => setMobileOpen(true)} logoUrl={branding?.logoUrl ?? null} />
      <TopBarActions
        role={role}
        name={name}
        initialProfile={initialSidebarProfile}
      />
      {/* Continues the logo header's bottom edge across the content area
          with a copper accent. Lives inside the scrollable region (not
          viewport-fixed) so it scrolls away with the rest of the page
          instead of staying pinned over content that's scrolled
          underneath it. Omitted on Scripts/Commission Calculator — see
          HeaderDivider. */}
      <HeaderDivider />
      <CardLayoutProvider enabled={isFullBleedRoute(pathname)}>
        <ContentContainer>{children}</ContentContainer>
      </CardLayoutProvider>
    </>
  );

  const shell = (
    <div
      className="flex min-h-screen flex-col bg-background lg:flex-row"
      style={{
        ...(branding?.colors ? brandingColorsToCssVars(branding.colors) : {}),
        ...suiteMockVars,
      } as React.CSSProperties}
    >
      <NotificationToaster />
      <SoundEffects />
      <CommandPalette role={role} initialProfile={initialSidebarProfile} />
      <Sidebar
        role={role}
        name={name}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        initialProfile={initialSidebarProfile}
        logoUrl={branding?.logoUrl ?? null}
      />
      <main
        className={cn(
          "relative min-w-0 flex-1 transition-[padding] duration-200 ease-out",
          // Base = the original full-bleed layout, unconditionally. The
          // overlay-card beta is a desktop-browser-only treatment — on a
          // phone-width screen, or inside the installed "Add to Home
          // Screen" web app regardless of its width (that's what the
          // `not (display-mode: standalone)` half of the override below
          // excludes), every agent gets this base layout no matter what.
          // Plain CSS media features, not a JS screen-size check — this
          // can't know the viewport or display-mode until after hydration,
          // which would mean flashing into the full-bleed layout on
          // desktop while that check runs.
          "overflow-y-auto px-4 pt-2 pb-8 sm:px-6 lg:px-10",
          // The card itself is the thing that should stay put as a fixed
          // overlay frame — only the page inside it scrolls. That needs
          // main pinned to exactly one viewport tall with nothing escaping
          // it (no scrolling of its own), so the card's own h-full +
          // overflow-y-auto below is what actually moves, not this. Only
          // takes effect once the `lg` width is already guaranteed by the
          // variant below, so there's no need for the base's own sm/lg
          // progressive steps here — just the one final value.
          "lg:[@media_not_(display-mode:standalone)]:h-screen lg:[@media_not_(display-mode:standalone)]:overflow-hidden lg:[@media_not_(display-mode:standalone)]:p-4",
        )}
      >
        <div
          className={cn(
            // `relative` has to track which element actually scrolls.
            // HeaderDivider's line and TopBarActions' icons are all
            // `position: absolute`, binding to the nearest positioned
            // ancestor — whichever one that is has to be the SAME element
            // whose overflow actually scrolls, or they end up visually
            // fixed while real content scrolls underneath them instead of
            // scrolling away with it.
            // - Below `lg`, or inside the installed web app: main itself
            //   scrolls (overflow-y-auto above), so main has to stay the
            //   positioned ancestor — this wrapper deliberately has no
            //   `relative` of its own there, or it'd hijack that (the line
            //   would inset to its edges instead of main's, landing short
            //   of the page edge and over page subtitles instead of below
            //   them).
            // - At `lg` and up, in a real browser: main is pinned
            //   non-scrolling (see its own comment above) and THIS div is
            //   what scrolls instead — so this is the one that needs to be
            //   `relative` there, or the line/icons bind to non-scrolling
            //   main and sit frozen on screen while the card's real
            //   content scrolls past them.
            "transition-[border-radius,background-color,box-shadow] duration-200 ease-out",
            // Base = the card's non-existence below `lg`/inside the
            // installed web app — a plain transparent pass-through. Every
            // class in the override below only ever takes effect once
            // `lg` is already guaranteed.
            "overflow-visible rounded-none border-0 bg-transparent shadow-none",
            // The card's shape — border, rounded corners, background,
            // shadow — shows on every page alike, Scripts/Commission
            // Calculator included. Only the F90 S.O.P. page's card is
            // always white with dark text regardless of the agency's
            // dark/light/green theme — see this class's own definition in
            // globals.css, gated to the same desktop/non-standalone
            // condition as the rest of these. Every other page keeps
            // following the selected theme.
            isF90Route(pathname) && "overlay-card-surface-light",
            // Solid near-black fill, not a gradient down to --background —
            // a gradient between two close darks just read as a flat gray
            // wash across the whole page. --overlay-card-surface is now
            // its own near-black step below --surface, so content cards
            // sitting on this card read as the one clearly lighter layer.
            "lg:[@media_not_(display-mode:standalone)]:relative lg:[@media_not_(display-mode:standalone)]:h-full lg:[@media_not_(display-mode:standalone)]:overflow-y-auto lg:[@media_not_(display-mode:standalone)]:rounded-[20px] lg:[@media_not_(display-mode:standalone)]:border lg:[@media_not_(display-mode:standalone)]:border-border lg:[@media_not_(display-mode:standalone)]:bg-[var(--overlay-card-surface)] lg:[@media_not_(display-mode:standalone)]:bg-[image:var(--page-glow)] lg:[@media_not_(display-mode:standalone)]:bg-no-repeat lg:[@media_not_(display-mode:standalone)]:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
            // The card's own content inset, though, is skipped on
            // Scripts/Commission Calculator — EmbeddedTool fills flush to
            // the card's edges instead (see CardLayoutProvider above).
            showCardPadding &&
              "lg:[@media_not_(display-mode:standalone)]:px-10 lg:[@media_not_(display-mode:standalone)]:pt-2 lg:[@media_not_(display-mode:standalone)]:pb-8",
          )}
        >
          {mainContent}
        </div>
      </main>
      {showTour && <TourOverlay role={role} />}
    </div>
  );

  // Wraps the whole shell (not just TourOverlay) so page content — like the
  // "Take the Platform Tour" button on Profile — can also reach useTour().
  return showTour ? <TourProvider role={role}>{shell}</TourProvider> : shell;
}
