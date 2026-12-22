import {
  Newspaper,
  Compass,
  Users,
  TrendingUp,
  Radar,
  FileText,
  BookOpen,
  Swords,
  Clapperboard,
  Video,
  FlaskConical,
  Sparkles,
  BarChart3,
  Target,
} from "lucide-react";

/** "Coming soon" copy for the 8 new Social Suite sections added per the
 * user's own reference screenshot of a more full-featured competitor
 * product's sidebar — these aren't ported from one of the original canvas
 * mockups, so there's no literal HTML to copy, just this same card shape
 * (see SocialsComingSoon.tsx, already shared with the Outbound Suite's own
 * locked tabs) with section-appropriate copy until each is built for real. */
export const DAILY_BRIEFING_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Your day, summarized before you open anything else",
  description:
    "A short daily brief waiting for you each morning — what moved overnight across your connected accounts, what needs a reply, and what to post today.",
  bullets: [
    {
      icon: Newspaper,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "One summary, every morning",
      description: "Overnight engagement, follower movement, and anything that needs your attention, in one card.",
    },
    {
      icon: Sparkles,
      iconBg: "rgba(241,140,65,0.16)",
      iconColor: "var(--sm-copper-hi)",
      title: "AI-written, not just numbers",
      description: "Plain-language takeaways instead of a wall of stats you have to interpret yourself.",
    },
    {
      icon: Target,
      iconBg: "rgba(34,211,238,0.16)",
      iconColor: "var(--sm-cyan)",
      title: "Tied to today's to-dos",
      description: "Surfaces what to post or follow up on today, pulled straight from Composer and the Inbox.",
    },
  ],
  closing: "When this launches, you'll be notified right here — no setup required, it just starts showing up.",
};

export const DECISION_CENTER_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "One place to decide what to do next",
  description:
    "A ranked list of the highest-leverage actions across every connected platform — which post to boost, which lead to follow up with, which account needs attention.",
  bullets: [
    {
      icon: Compass,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "Ranked, not just listed",
      description: "AI scores each suggested action by expected impact so you always work the top of the list first.",
    },
    {
      icon: BarChart3,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "Pulled from real data",
      description: "Driven by Analytics, the Inbox, and Quote Bank — not a generic checklist.",
    },
    {
      icon: Target,
      iconBg: "rgba(241,140,65,0.16)",
      iconColor: "var(--sm-copper-hi)",
      title: "One click to act",
      description: "Each suggestion links straight to the page where you can act on it.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const AUDIENCE_INTELLIGENCE_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Know who's actually watching",
  description: "A breakdown of your audience across every connected platform — demographics, active hours, and where your best leads are coming from.",
  bullets: [
    {
      icon: Users,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "Demographics, in one view",
      description: "Age, location, and platform mix pulled together instead of five separate dashboards.",
    },
    {
      icon: BarChart3,
      iconBg: "rgba(34,211,238,0.16)",
      iconColor: "var(--sm-cyan)",
      title: "When your audience is online",
      description: "Active-hours heatmap to inform Composer's suggested posting times.",
    },
    {
      icon: Target,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "Which content finds new people",
      description: "See which posts are reaching non-followers vs. your existing audience.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const GROWTH_INTELLIGENCE_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Track what's actually growing your accounts",
  description: "Follower growth, reach trends, and which content types are driving them — across every connected platform, over time.",
  bullets: [
    {
      icon: TrendingUp,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "Growth over time, not a snapshot",
      description: "Trend lines instead of a single day's numbers, so you can tell a real trend from noise.",
    },
    {
      icon: BarChart3,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "By content type",
      description: "See whether Clips, quotes, or regular posts are doing the most for growth.",
    },
    {
      icon: Target,
      iconBg: "rgba(241,140,65,0.16)",
      iconColor: "var(--sm-copper-hi)",
      title: "Actionable, not just historical",
      description: "Surfaces what to do more of, feeding straight into Decision Center.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const COMPETITORS_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "See how you stack up",
  description: "Track other agents' and agencies' public accounts side-by-side with your own — posting cadence, engagement, and what's working for them.",
  bullets: [
    {
      icon: Radar,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "Track accounts you choose",
      description: "Add any public account in the final expense space and watch their public metrics over time.",
    },
    {
      icon: BarChart3,
      iconBg: "rgba(248,113,113,0.16)",
      iconColor: "var(--sm-red)",
      title: "Side-by-side comparison",
      description: "See your growth and engagement next to theirs, not in a separate tab.",
    },
    {
      icon: Sparkles,
      iconBg: "rgba(34,211,238,0.16)",
      iconColor: "var(--sm-cyan)",
      title: "What's working for them",
      description: "AI notes on their highest-performing content, as a source of ideas for your own.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const SCRIPT_LIBRARY_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Proven hooks and scripts, ready to use",
  description: "A library of short-form video scripts and hooks for final expense content — browse by topic, save your favorites, send straight to Composer.",
  bullets: [
    {
      icon: FileText,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "Organized by topic",
      description: "Objection-handling, product explainers, trust-building — browse scripts by what you're trying to say.",
    },
    {
      icon: Sparkles,
      iconBg: "rgba(241,140,65,0.16)",
      iconColor: "var(--sm-copper-hi)",
      title: "AI-adaptable",
      description: "Customize any script to your own voice and state before using it.",
    },
    {
      icon: Target,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "Straight to Composer",
      description: "Send a script directly into a new post instead of copy-pasting between tabs.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const BRAND_KNOWLEDGE_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Teach the AI your brand, once",
  description: "Your voice, your talking points, your compliance guardrails — set once so every AI-generated caption, script, and reply already sounds like you.",
  bullets: [
    {
      icon: BookOpen,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "One place for your voice",
      description: "Tone, go-to phrases, and what to avoid — referenced by every AI tool in the suite.",
    },
    {
      icon: Sparkles,
      iconBg: "rgba(34,211,238,0.16)",
      iconColor: "var(--sm-cyan)",
      title: "Used everywhere automatically",
      description: "Composer's AI captions, Clips, and the AI War Room all pull from the same brand profile.",
    },
    {
      icon: Target,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "Compliance-aware",
      description: "Bake in state and carrier-specific disclaimers so you're never second-guessing a caption.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const AI_WAR_ROOM_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Brainstorm content with AI, in real time",
  description: "A chat-style workspace for working through content ideas, angles, and hooks with AI before you ever open Composer.",
  bullets: [
    {
      icon: Swords,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "Back-and-forth, not one-shot",
      description: "Refine an idea over several turns instead of generating one caption and hoping it lands.",
    },
    {
      icon: BookOpen,
      iconBg: "rgba(241,140,65,0.16)",
      iconColor: "var(--sm-copper-hi)",
      title: "Knows your brand",
      description: "Draws on your Brand Knowledge profile and Script Library so suggestions already sound like you.",
    },
    {
      icon: Target,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "Ends in a draft, not just talk",
      description: "Send any idea straight to Composer the moment it's ready.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const PRODUCTION_COMMAND_CENTER_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Track content from idea to posted",
  description: "A pipeline view of everything in progress — scripted, recorded, edited, scheduled, posted — across every platform, in one board.",
  bullets: [
    {
      icon: Clapperboard,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "A board, not a list",
      description: "See every piece of content's stage at a glance instead of digging through Composer and the Calendar separately.",
    },
    {
      icon: Target,
      iconBg: "rgba(34,211,238,0.16)",
      iconColor: "var(--sm-cyan)",
      title: "Nothing falls through",
      description: "Know exactly what's waiting on you vs. waiting on scheduling.",
    },
    {
      icon: Video,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "Connects Recording Studio and Composer",
      description: "Move a piece from recorded straight into a scheduled post without leaving the board.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const RECORDING_STUDIO_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Record and trim clips without leaving the suite",
  description: "A built-in recorder for quick talking-head clips — record, trim, and send straight to AI Clips Studio for captioning and scoring.",
  bullets: [
    {
      icon: Video,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "Record right in the browser",
      description: "No separate app — record a take, re-take it, and move on.",
    },
    {
      icon: FlaskConical,
      iconBg: "rgba(241,140,65,0.16)",
      iconColor: "var(--sm-copper-hi)",
      title: "Quick trims before upload",
      description: "Cut dead air at the start and end without a full editor.",
    },
    {
      icon: Target,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "Flows into AI Clips Studio",
      description: "Every recording lands in the Clips pipeline for captioning and a performance score.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};

export const TRIAL_REEL_LABORATORY_COMING_SOON = {
  pillLabel: "Coming soon",
  heading: "Test a reel before you commit to it",
  description: "Post a clip privately or to a small audience first, see how it performs, then decide whether to push it to your full audience.",
  bullets: [
    {
      icon: FlaskConical,
      iconBg: "rgba(198,109,53,0.16)",
      iconColor: "var(--sm-copper)",
      title: "Low-stakes testing",
      description: "Try a hook or edit on a small slice of your audience before a full release.",
    },
    {
      icon: BarChart3,
      iconBg: "rgba(34,211,238,0.16)",
      iconColor: "var(--sm-cyan)",
      title: "Early performance signal",
      description: "See early engagement before deciding whether to boost, repost, or shelve it.",
    },
    {
      icon: Target,
      iconBg: "rgba(52,211,153,0.16)",
      iconColor: "var(--sm-green)",
      title: "One click to go wide",
      description: "Promote a winning trial straight to your full audience from the same screen.",
    },
  ],
  closing: "When this launches, you'll be notified right here.",
};
