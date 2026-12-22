import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Barlow, Michroma, IBM_Plex_Mono, Space_Grotesk, Inter } from "next/font/google";
import { auth } from "@/lib/auth";
import { Providers } from "./providers";
import { AppLoaderGate } from "@/components/loader/AppLoaderGate";
import "./globals.css";

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["400", "600", "700", "800", "900"],
});

const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

// Used only by the boot-animation loader (components/loader/AppLoader.tsx) —
// its wordmark and HUD readouts.
const michroma = Michroma({
  variable: "--font-michroma",
  subsets: ["latin"],
  weight: "400",
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// Outbound Suite and Social Suite's own type system, ported straight from
// the reference mockups' theme.css (Space Grotesk for display headings/
// stat numbers, Inter for body text — see suite-mockup.css's --sm-font-*
// variables). Neither was loaded anywhere before this: suite-mockup.css
// referenced them by their plain Google font names, which next/font/google
// never actually registers under (it generates its own internal
// font-family name per font and only exposes it through this `variable`
// CSS custom property — same reason barlowCondensed below is consumed as
// var(--font-barlow-condensed) everywhere, never the bare string "Barlow
// Condensed"). Without this, every h1/h2/stat-value/pill/nav-item across
// both suites was silently falling back to the browser's own system-ui
// font instead, which is most of why the redesign kept reading as "the
// same app, recolored" rather than visually distinct.
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "700"],
});

const interFont = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const SITE_URL = "https://www.agentaccelerator.org";
const SITE_DESCRIPTION =
  "Agent Accelerator is Tier 1 Financial's all-in-one platform for a multi-BGA insurance brokerage — mortgage protection, health insurance, and annuities — with lead management, commission tracking, compliance, and team hierarchy tools for agents, managers, and admins.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Agent Accelerator | Tier 1 Financial",
    template: "%s | Agent Accelerator",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Agent Accelerator",
    title: "Agent Accelerator | Tier 1 Financial",
    description: SITE_DESCRIPTION,
    images: [{ url: "/icon.png", width: 512, height: 512, alt: "Tier 1 Financial" }],
  },
  twitter: {
    card: "summary",
    title: "Agent Accelerator | Tier 1 Financial",
    description: SITE_DESCRIPTION,
    images: ["/icon.png"],
  },
  // Without this, iOS's "Add to Home Screen" only launches standalone for
  // the exact page that was current when added — navigating anywhere else
  // (Book of Business, Reports, etc.) drops back into regular Safari with
  // the address bar. This, together with app/manifest.ts, keeps every route
  // in the standalone app window.
  appleWebApp: {
    capable: true,
    title: "Agent Accelerator",
    // "black" (opaque) rather than "black-translucent" — translucent draws
    // app content underneath the status bar/notch, which would need safe-
    // area padding added everywhere to avoid the mobile header sitting
    // under it. Not worth that scope for this fix.
    statusBarStyle: "black",
  },
  other: {
    // Next only emits the modern, unprefixed mobile-web-app-capable tag.
    // Older iOS only recognizes this legacy Apple-prefixed one — harmless
    // to include both.
    "apple-mobile-web-app-capable": "yes",
  },
};

// Without this, a browser/OS "auto dark theme" heuristic (Chrome's forced
// dark mode is the common culprit) can decide this page needs help and
// repaint pure black as a washed-out gray, throwing off every glow/shadow
// that was tuned against true black — this tells it the page is already
// intentionally dark and to leave it alone.
export const viewport: Viewport = {
  colorScheme: "dark",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <html
      lang="en"
      className={`${barlowCondensed.variable} ${barlow.variable} ${michroma.variable} ${ibmPlexMono.variable} ${spaceGrotesk.variable} ${interFont.variable} h-full antialiased`}
    >
      <head>
        {/* Reads the saved theme choice and sets data-theme before first
            paint — the lib/useTheme.ts hook does the same thing, but as a
            React effect that only runs after hydration, which would flash
            dark-then-(light/green) on every load for anyone who picked one
            of the other two. Skipped on /login specifically: that
            preference lives in localStorage, which outlives the session it
            was set during, so without this check, logging out after
            picking light/green mode would leave the credentials form
            sitting on that background the next time someone opens the link
            — a login page should always be dark, same as if another theme
            had never been touched. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              '(function(){try{var t=localStorage.getItem("portal-theme");if((t==="light"||t==="green")&&location.pathname!=="/login"){document.documentElement.setAttribute("data-theme",t);}}catch(e){}})();',
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <AppLoaderGate>
          <Providers session={session}>{children}</Providers>
        </AppLoaderGate>
      </body>
    </html>
  );
}
