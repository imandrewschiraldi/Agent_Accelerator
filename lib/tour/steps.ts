export type Role = "ADMIN" | "MANAGER" | "AGENT";

export type TourStep = {
  /** Stable id — persisted to resume a tour across page navigations/reloads. */
  id: string;
  /** Route the viewer is sent to before this step's target is looked up. */
  path: string;
  /** CSS selector for the element to spotlight. Omit for a centered, elementless step (intro/outro). */
  selector?: string;
  title: string;
  body: string;
  /** Omit to show for both Manager and Agent — the only roles this tour is ever shown to. */
  roles?: Role[];
};

export type TourSection = {
  label: string;
  steps: TourStep[];
};

// The platform tour — every role gets it now, Admin included (see
// AppShell.tsx; Admin used to be excluded by design, before Outbound Suite
// and the rest of Admin's own tooling existed). Every step navigates to the
// real page and spotlights a real element — nothing here is a mock-up, so a
// step whose target doesn't exist for a given viewer (a flag-gated page like
// Vault or Recruiting Radar, or anything `roles` excludes the viewer from)
// is skipped automatically by the tour engine rather than left dangling.
export const TOUR_SECTIONS: TourSection[] = [
  {
    label: "Getting Started",
    steps: [
      {
        id: "intro",
        path: "/overview",
        title: "Welcome to Tier 1 Financial",
        body: "This tour walks through every section of the platform. Use Next/Back to step through it in order, or open the menu any time to jump straight to a topic.",
      },
      {
        id: "sidebar-profile-link",
        path: "/overview",
        selector: '[data-tour="sidebar-profile-link"]',
        title: "Your Profile Menu",
        body: "Click your name/photo here any time to open a menu — My Profile (your picture, contact details, password, and Demo Mode), Interaction Sounds, this tour, and Log Out all live there.",
      },
      {
        id: "profile-picture",
        path: "/profile",
        selector: '[data-tour="profile-picture-button"]',
        title: "Add a Profile Picture",
        body: 'Click your photo (or the "Change picture" link beside it) to upload one. It shows up next to your name across the Leaderboard, Team Chat, and anywhere else your activity appears.',
      },
      {
        id: "push-notifications",
        path: "/profile",
        selector: '[data-tour="push-notifications-card"]',
        title: "Turn On Notifications",
        body: "Enable push notifications on this device to get alerted for new leads, goals you hit, and Team Chat messages — even when the app isn't open.",
      },
      {
        id: "sidebar-search",
        path: "/overview",
        selector: '[data-tour="sidebar-search"]',
        title: "Search Everything",
        body: "One search box for the whole platform — leads/contacts, carriers, training lessons, and lead vendors, plus any page by name.",
      },
      {
        id: "ask-gemini",
        path: "/overview",
        selector: '[data-tour="ask-gemini-box"]',
        title: "Ask A.T.L.A.S.",
        body: "Type or dictate a question — underwriting/carrier-eligibility questions pull from the agency's own guidelines, everything else (industry terms, markets, lead vendors, and more) gets a live web search. Press ⌘K (Ctrl+K on Windows) to open it from anywhere, and resize it from the bottom-right corner once a conversation's open.",
      },
      {
        id: "notification-bell",
        path: "/overview",
        selector: '[data-tour="notification-bell"]',
        title: "In-App Notifications",
        body: "The bell shows your notification history inside the app regardless of whether push is turned on — click it any time to see what you've missed.",
      },
    ],
  },
  {
    label: "Overview",
    steps: [
      {
        id: "overview",
        path: "/overview",
        selector: 'a[href="/overview"]',
        title: "Overview",
        body: "Your home page — this is what you land on first. Recent Team Chat activity and newly added Training show up here automatically, alongside the two sections below.",
      },
      {
        id: "kpi-tracker",
        path: "/overview",
        selector: 'a[href="/agent/kpi-tracker"]',
        title: "KPI Tracker",
        body: "Log today's dials, appointments, presentations, and closes as you go — AP submitted is filled in automatically from your submitted policies. My History rolls it up into a weekly view.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "submit-policy",
        path: "/submit-policy",
        selector: 'a[href="/submit-policy"]',
        title: "Submit Policy",
        body: "Log a new sale here — carrier, product, premium, and the lead it came from.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "announcements-carousel",
        path: "/overview",
        selector: '[data-tour="announcements-carousel"]',
        title: "Announcements",
        body: "Training videos and downloadable flyers/graphics, scrolling on their own — pause it or step through manually with the arrows beside it.",
      },
      {
        id: "hall-of-fame",
        path: "/overview",
        selector: '[data-tour="hall-of-fame-card"]',
        title: "Hall of Fame",
        body: "Your progress toward this calendar year's issued-premium milestone, updated the moment a policy of yours is marked issued.",
      },
    ],
  },
  {
    label: "Dashboards",
    steps: [
      {
        id: "dashboard",
        path: "/dashboard",
        selector: 'a[href="/dashboard"]',
        title: "Dashboard",
        body: "Your own production at a glance — KPIs, goals, and analytics, all derived from the policies you've submitted.",
      },
      {
        id: "dashboard-range",
        path: "/dashboard",
        selector: '[data-tour="dashboard-range-select"]',
        title: "Change the Timeframe",
        body: "Switch between Daily, Weekly, Monthly, Year-to-Date, or All — the KPIs and analytics below update to match whichever one you pick.",
      },
    ],
  },
  {
    label: "Agency Overview",
    steps: [
      {
        id: "agency-dashboard",
        path: "/agency",
        selector: 'a[href="/agency"]',
        title: "Agency Dashboard",
        body: "The whole agency's production rolled up in one place — the same KPIs and analytics as your own Dashboard, just agency-wide instead of personal.",
      },
      {
        id: "leaderboard",
        path: "/leaderboard",
        selector: 'a[href="/leaderboard"]',
        title: "Leaderboard",
        body: "Where the agency's top producers stack up — an admin can turn this off agency-wide from here too.",
      },
      {
        id: "calendar",
        path: "/calendar",
        selector: 'a[href="/calendar"]',
        title: "Calendar",
        body: "Your own appointments plus anything agency-wide — add an event, or switch between Month/Week/Day up top.",
      },
      {
        id: "reports",
        path: "/reports",
        selector: 'a[href="/reports"]',
        title: "Reports",
        body: "Pull a production report across any date range and export it — the same underlying numbers as Dashboard, in a flat exportable table.",
      },
      {
        id: "recruiting-radar",
        path: "/admin/recruiting-radar",
        selector: 'a[href="/admin/recruiting-radar"]',
        title: "Recruiting Radar",
        body: "Track recruiting conversations and candidates through each stage, from first contact to licensed.",
      },
      {
        id: "hierarchy",
        path: "/hierarchy",
        selector: 'a[href="/hierarchy"]',
        title: "Hierarchy",
        body: "The agency's full downline tree — who reports to whom, and each person's comp level.",
        roles: ["ADMIN", "MANAGER"],
      },
    ],
  },
  {
    label: "Training",
    steps: [
      {
        id: "training-agent",
        path: "/agent/training",
        selector: 'a[href="/agent/training"]',
        title: "Training",
        body: "Onboarding lessons and ongoing training modules — each module breaks down into chapters, then individual lessons.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "f90-sop",
        path: "/f90",
        selector: 'a[href="/f90"]',
        title: "First 90 Days",
        body: "Your day-by-day roadmap for your first 90 days — check off each step as you go, and a certificate unlocks once you've hit the graduation requirements.",
        roles: ["MANAGER", "AGENT"],
      },
    ],
  },
  {
    label: "Team Chat",
    steps: [
      {
        id: "team-chat",
        path: "/chat",
        selector: 'a[href="/chat"]',
        title: "Team Chat",
        body: "The whole agency's group chat — organized into channels, with pinned messages, reactions, and image sharing.",
      },
      {
        id: "chat-channels",
        path: "/chat",
        selector: '[data-tour="chat-channel-list"]',
        title: "Channels",
        body: "Every channel you have access to lives here — click one to switch to it. Admins and managers can create new channels and categories with the + buttons.",
      },
      {
        id: "chat-composer",
        path: "/chat",
        selector: '[data-tour="chat-composer"]',
        title: "Send a Message",
        body: "Type here and hit Enter to send (Shift+Enter for a new line). You can also attach an image with the button to the left.",
      },
    ],
  },
  {
    label: "Leads",
    steps: [
      {
        id: "my-leads",
        path: "/agent/dashboard",
        selector: 'a[href="/agent/dashboard"]',
        title: "Contacts",
        body: "Every lead currently assigned to you, with its status and contact info.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "agent-vault",
        path: "/agent/vault",
        selector: 'a[href="/agent/vault"]',
        title: "Vault",
        body: "Fresh leads waiting to be claimed — grab one and it moves straight to your own Contacts.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "buy-leads",
        path: "/agent/buy-leads",
        selector: 'a[href="/agent/buy-leads"]',
        title: "Buy Leads",
        body: "Trusted third-party lead vendors to supplement what comes through the Vault.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "book-of-business",
        path: "/book-of-business",
        selector: 'a[href="/book-of-business"]',
        title: "Book of Business",
        body: "Every policy you've submitted, with its status, in one place.",
        roles: ["MANAGER", "AGENT"],
      },
    ],
  },
  {
    label: "Selling Tools",
    steps: [
      {
        id: "scripts-overview",
        path: "/scripts",
        selector: '[data-tour="embedded-tool"]',
        title: "Scripts",
        body: "An interactive call script, not just something to read off — it's broken into every section of the sales framework, each with its own built-in objections and rebuttals so you always have an answer ready, wherever the call goes.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "quote-tool",
        path: "/quoter",
        selector: 'a[href="/quoter"]',
        title: "Quote Tool",
        body: "Run quotes across carriers for a prospect right from the app.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "underwriting-genie",
        path: "/underwriting-genie",
        selector: 'a[href="/underwriting-genie"]',
        title: "Underwriting Genie",
        body: "Ask underwriting questions and get instant guidance on carrier guidelines.",
      },
      {
        id: "commission-calculator",
        path: "/commission-calculator",
        selector: 'a[href="/commission-calculator"]',
        title: "Commission Calculator",
        body: "Estimate your commission on a sale before you submit it.",
        roles: ["MANAGER", "AGENT"],
      },
      {
        id: "carrier-resources-agent",
        path: "/carrier-resources",
        selector: 'a[href="/carrier-resources"]',
        title: "Carrier Resources",
        body: "Phone numbers and portal links for every carrier you write with, in one place.",
        roles: ["MANAGER", "AGENT"],
      },
    ],
  },
  {
    label: "Admin Tools",
    steps: [
      {
        id: "admin-leads",
        path: "/admin/leads",
        selector: 'a[href="/admin/leads"]',
        title: "Leads",
        body: "The agency-wide opportunity board, every agent's leads included — drag between pipeline stages, filter, and bulk-assign.",
        roles: ["ADMIN"],
      },
      {
        id: "admin-leads-vault",
        path: "/admin/leads/vault",
        selector: 'a[href="/admin/leads/vault"]',
        title: "Vault",
        body: "Fresh, unclaimed leads waiting for an agent to grab them — manage what's in here agency-wide.",
        roles: ["ADMIN"],
      },
      {
        id: "admin-lead-vendors",
        path: "/admin/lead-vendors",
        selector: 'a[href="/admin/lead-vendors"]',
        title: "Lead Vendors",
        body: "The third-party vendors agents can buy leads from on their own Buy Leads page — add or edit one here.",
        roles: ["ADMIN"],
      },
      {
        id: "pipeline-stages",
        path: "/admin/pipeline-stages",
        selector: 'a[href="/admin/pipeline-stages"]',
        title: "Pipeline Stages",
        body: "The columns every agent's Book of Business and Leads boards are built from — add, rename, reorder, or recolor a stage here.",
        roles: ["ADMIN"],
      },
      {
        id: "custom-fields",
        path: "/admin/custom-fields",
        selector: 'a[href="/admin/custom-fields"]',
        title: "Custom Fields",
        body: "Add your own fields to a lead's record, beyond what's built in.",
        roles: ["ADMIN"],
      },
      {
        id: "automations",
        path: "/admin/automations",
        selector: 'a[href="/admin/automations"]',
        title: "Automations",
        body: "Rules that fire on their own — move a lead to a stage, send a notification, assign an agent — triggered by whatever condition you set.",
        roles: ["ADMIN"],
      },
      {
        id: "tags-lead-types",
        path: "/admin/agency-options",
        selector: 'a[href="/admin/agency-options"]',
        title: "Tags & Lead Types",
        body: "The tag and lead-type options available everywhere else in the app — manage the list here.",
        roles: ["ADMIN"],
      },
      {
        id: "admin-carrier-resources",
        path: "/admin/carrier-resources",
        selector: 'a[href="/admin/carrier-resources"]',
        title: "Carrier Resources",
        body: "The phone numbers and portal links every agent sees on their own Carrier Resources page — manage the list here.",
        roles: ["ADMIN"],
      },
      {
        id: "admin-agents",
        path: "/admin/agents",
        selector: 'a[href="/admin/agents"]',
        title: "Agents",
        body: "Every agent in the agency — invite a new one, change a role or comp level, or deactivate an account.",
        roles: ["ADMIN"],
      },
      {
        id: "carrier-rates",
        path: "/admin/carriers",
        selector: 'a[href="/admin/carriers"]',
        title: "Carrier Rates",
        body: "Carrier and product contract levels — what the Commission Calculator and commission imports both pull from.",
        roles: ["ADMIN"],
      },
      {
        id: "commission-import",
        path: "/admin/commission-import",
        selector: 'a[href="/admin/commission-import"]',
        title: "Commission Import",
        body: "Upload a carrier's commission statement and match it against submitted policies, instead of entering each one by hand.",
        roles: ["ADMIN"],
      },
      {
        id: "compliance",
        path: "/admin/compliance",
        selector: 'a[href="/admin/compliance"]',
        title: "Compliance",
        body: "Licensing, E&O, and AML renewal dates across every agent — see what's expiring before it lapses.",
        roles: ["ADMIN"],
      },
      {
        id: "quick-links",
        path: "/admin/quick-links",
        selector: 'a[href="/admin/quick-links"]',
        title: "Quick Links",
        body: "The shortcuts that show up on every agent's own Overview page — manage the list here.",
        roles: ["ADMIN"],
      },
      {
        id: "admin-kpi-tracker",
        path: "/admin/kpi-tracker",
        selector: 'a[href="/admin/kpi-tracker"]',
        title: "KPI Tracker",
        body: "Dials, appointments, presentations, and closes rolled up agency-wide instead of per agent.",
        roles: ["ADMIN"],
      },
      {
        id: "admin-f90",
        path: "/admin/f90",
        selector: 'a[href="/admin/f90"]',
        title: "F90 S.O.P.",
        body: "See every agent's progress through their First 90 Days roadmap, and edit the roadmap's own content.",
        roles: ["ADMIN"],
      },
      {
        id: "admin-training",
        path: "/admin/training",
        selector: 'a[href="/admin/training"]',
        title: "Training",
        body: "Build and edit the modules, chapters, and lessons every agent sees on their own Training page.",
        roles: ["ADMIN"],
      },
    ],
  },
  {
    label: "Outbound Suite",
    steps: [
      {
        id: "outbound-suite-intro",
        path: "/overview",
        title: "Outbound Suite",
        body: "A whole second sidebar for text-based outreach, lead by lead or in bulk campaigns — switch to it any time with the Home/Outbound Suite toggle above the search box.",
        roles: ["ADMIN"],
      },
      {
        id: "outbound-overview",
        path: "/outbound/overview",
        selector: 'a[href="/outbound/overview"]',
        title: "Overview",
        body: "Total contacts, active campaigns, replies and appointments in the last 24 hours, and anything the AI handed back to a human — all at a glance.",
        roles: ["ADMIN"],
      },
      {
        id: "outbound-inbox",
        path: "/outbound/inbox",
        selector: 'a[href="/outbound/inbox"]',
        title: "Inbox",
        body: "Every text conversation in one place — filter by Interested/Booked/Neutral/Leads/Needs You, search by name or number, and reply right from the thread. An AI-written summary sits at the top of each conversation so you can catch up in a glance.",
        roles: ["ADMIN"],
      },
      {
        id: "outbound-leads",
        path: "/outbound/leads",
        selector: 'a[href="/outbound/leads"]',
        title: "Outbound Leads",
        body: "Every contact enrolled in outbound texting, with their sentiment and status — this is the pool campaigns and lists pull from.",
        roles: ["ADMIN"],
      },
      {
        id: "outbound-campaigns",
        path: "/outbound/campaigns",
        selector: 'a[href="/outbound/campaigns"]',
        title: "Campaigns",
        body: "Scripted multi-step text sequences — build one, pick a list to run it against, then start or pause it from here.",
        roles: ["ADMIN"],
      },
      {
        id: "outbound-ai-agent",
        path: "/outbound/ai-agent",
        selector: 'a[href="/outbound/ai-agent"]',
        title: "AI Agents",
        body: "Turn on AI auto-reply so replies get handled (and appointments booked) without you typing a word — give it its own instructions and qualifying rules, and it hands a conversation back to a human the moment it's out of its depth.",
        roles: ["ADMIN"],
      },
      {
        id: "outbound-manage",
        path: "/outbound/manage",
        selector: 'a[href="/outbound/manage"]',
        title: "Manage",
        body: "Connect Sendblue (the number texts actually send from) and your Google Sheet (for a live-synced lead source) — the two things Outbound Suite needs to actually run.",
        roles: ["ADMIN"],
      },
    ],
  },
  {
    label: "Wrap-Up",
    steps: [
      {
        id: "outro",
        path: "/overview",
        title: "That's the Platform",
        body: "That covers every section. Come back to this tour any time from your profile menu in the sidebar, or the Platform Tour button on your Profile page — jump straight to any topic from its menu.",
      },
    ],
  },
];

export const ALL_STEPS: TourStep[] = TOUR_SECTIONS.flatMap((s) => s.steps);

export function visibleSections(role: Role): TourSection[] {
  return TOUR_SECTIONS.map((section) => ({
    ...section,
    steps: section.steps.filter(
      (step) => !step.roles || step.roles.includes(role),
    ),
  })).filter((section) => section.steps.length > 0);
}

export function visibleSteps(role: Role): TourStep[] {
  return ALL_STEPS.filter((step) => !step.roles || step.roles.includes(role));
}
