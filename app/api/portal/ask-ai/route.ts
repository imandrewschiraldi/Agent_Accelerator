import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { buildUnderwritingContext } from "@/lib/underwriting/aiContext";
import { db } from "@/lib/db";
import { getCalendarEventsForUser } from "@/lib/calendarEvents";
import { shiftToZone, zonedWallTimeToInstant } from "@/lib/timeZoneMath";
import { startOfDay, startOfWeek, addDays, expandOccurrences, formatTime } from "@/lib/calendarRecurrence";
import { metricsForWindow, activeGoalsFor } from "@/lib/personalDashboard";
import { GOAL_CATEGORY_LABELS, GOAL_CATEGORY_FORMAT } from "@/lib/personalDashboardShared";
import { rangeSince } from "@/lib/dashboardRange";
import { F90_TOTAL_STEPS } from "@/lib/f90Content";
import { computeNextBestActions } from "@/lib/nextBestAction";

// "-latest" alias instead of a pinned version (gemini-2.5-flash/2.0-flash
// both now 404 — Google retires pinned versions) so this keeps working as
// the model behind the alias rotates. "flash-lite", not the full "flash"
// alias: the full alias was returning 503 "high demand" at the time this
// was wired up, while flash-lite answered cleanly — more than enough model
// for a quick insurance/underwriting Q&A box anyway.
const GEMINI_MODEL = "gemini-flash-lite-latest";
// Streamed (not a single blocking call) so the final answer can start
// appearing to the user — and, in hands-free mode, start being spoken —
// word by word as Gemini generates it, instead of the whole exchange going
// silent until the entire answer (plus however many tool-call round trips
// it took to get there) has fully landed. `alt=sse` is what gets the
// Generative Language API to emit standard "data: {...}\n\n" lines instead
// of one slowly-growing JSON array, which is far simpler to parse
// incrementally as it arrives.
const GEMINI_STREAM_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse`;

/** Reads a fetch Response's body as Gemini's SSE stream, yielding each
 *  parsed `data: {...}` chunk (a partial GenerateContentResponse) as it
 *  arrives, rather than waiting for the whole response to finish. */
async function* iterateGeminiSse(res: Response): AsyncGenerator<Record<string, unknown>> {
  const reader = res.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary: number;
    while ((boundary = buffer.indexOf("\n\n")) !== -1) {
      const rawEvent = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const jsonText = rawEvent
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trim())
        .join("");
      if (!jsonText || jsonText === "[DONE]") continue;
      try {
        yield JSON.parse(jsonText);
      } catch {
        // A boundary split mid-JSON (shouldn't happen with well-formed SSE,
        // but a malformed/partial chunk just gets skipped rather than
        // crashing the whole stream over one bad frame).
      }
    }
  }
}

const LINKUP_URL = "https://api.linkup.so/v1/search";
const FIRECRAWL_URL = "https://api.firecrawl.dev/v2/search";

type Source = { uri: string; title: string };
type LiveSearchResult = { contextText: string; sources: Source[] };

// Firecrawl returns raw results (title/url/description per hit), not a
// synthesized answer, so the top hits get folded into a short bulleted
// context block for Gemini to read rather than quoted as a ready answer.
async function firecrawlSearch(apiKey: string, query: string): Promise<LiveSearchResult | null> {
  try {
    const res = await fetch(FIRECRAWL_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ query, limit: 5 }),
    });
    if (!res.ok) {
      console.error("Firecrawl API error", res.status, await res.text().catch(() => ""));
      return null;
    }
    const data = await res.json();
    const hits: Array<{ url?: string; title?: string; description?: string }> = data?.data?.web ?? [];
    const seen = new Set<string>();
    const sources: Source[] = [];
    const lines: string[] = [];
    for (const hit of hits) {
      if (!hit.url || seen.has(hit.url)) continue;
      seen.add(hit.url);
      lines.push(`- ${hit.title ?? hit.url} (${hit.url}): ${hit.description ?? ""}`);
      sources.push({ uri: hit.url, title: hit.title || hit.url });
      if (sources.length >= 5) break;
    }
    return lines.length ? { contextText: lines.join("\n"), sources } : null;
  } catch (err) {
    console.error("Firecrawl API request failed", err);
    return null;
  }
}

// LinkUp's sourcedAnswer already synthesizes a written answer from its
// sources, used as-is for the context block.
async function linkupSearch(apiKey: string, query: string): Promise<LiveSearchResult | null> {
  try {
    const res = await fetch(LINKUP_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ q: query, depth: "standard", outputType: "sourcedAnswer" }),
    });
    if (!res.ok) {
      console.error("LinkUp API error", res.status, await res.text().catch(() => ""));
      return null;
    }
    const data = await res.json();
    const answer: string | undefined = data?.answer;
    if (!answer) return null;
    const rawSources: Array<{ name?: string; url?: string }> = data?.sources ?? [];
    const seen = new Set<string>();
    const sources: Source[] = [];
    for (const s of rawSources) {
      if (!s.url || seen.has(s.url)) continue;
      seen.add(s.url);
      sources.push({ uri: s.url, title: s.name || s.url });
      if (sources.length >= 5) break;
    }
    const sourceLines = sources.map((s) => `- ${s.title} (${s.uri})`).join("\n");
    return { contextText: sourceLines ? `${answer}\n\nSources:\n${sourceLines}` : answer, sources };
  } catch (err) {
    console.error("LinkUp API request failed", err);
    return null;
  }
}

// Firecrawl is the primary live-search backend (generous free tier);
// LinkUp is a fallback for when Firecrawl errors out or its key is
// missing/exhausted, so a single provider outage doesn't take down search
// entirely. Either key can be absent without failing the request — the
// assistant still answers from the guide excerpts/general knowledge alone.
async function liveSearch(query: string): Promise<LiveSearchResult | null> {
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  if (firecrawlKey) {
    const result = await firecrawlSearch(firecrawlKey, query);
    if (result) return result;
  }
  const linkupKey = process.env.LINKUP_API_KEY;
  if (linkupKey) {
    return linkupSearch(linkupKey, query);
  }
  return null;
}

type CrmRecord = { label: string; href: string };

// A.T.L.A.S.'s one real function-calling tool — search the signed-in
// agent's own leads and client policies by name, phone, or email. Scoped
// to the caller's own book regardless of role (same as every other
// agent-facing query in this app, e.g. lib/agentLeads.ts), not an
// agency-wide search, so this never surfaces another agent's book through
// the assistant. Returns a handful of matches plus a deep link per record
// — the one thing the assistant is told to put directly in its reply
// (see SYSTEM_INSTRUCTION's existing "include that one link right in the
// answer" rule), rather than a separate citations list.
const CRM_SEARCH_TOOL = {
  name: "search_crm",
  description:
    "Search the signed-in agent's own CRM — their leads/contacts and their client policies — by a person's name, phone number, or email. Use this whenever the question is about a specific person who might be in the agent's own book (\"pull up Sarah Jenkins\", \"what's John's phone number\", \"is she in my vault\", \"what policy does he have\"), not for general industry questions.",
  parameters: {
    type: "OBJECT",
    properties: {
      query: {
        type: "STRING",
        description: "The name, phone number, or email to search for.",
      },
    },
    required: ["query"],
  },
};

// A.T.L.A.S.'s second tool — live web search, now gated behind Gemini's
// own decision rather than running on every single question regardless of
// need (the previous design), specifically to conserve Firecrawl/LinkUp
// credits. The description below is what used to be baked into
// SYSTEM_INSTRUCTION as "every question gets searched" — now it's Gemini's
// own call about when a question actually needs current/external data.
const WEB_SEARCH_TOOL = {
  name: "web_search",
  description:
    "Searches the live web for current, external information. Call this for anything you're not fully confident answering from training alone: lead vendors, current financial markets/stocks/crypto/housing, funeral/burial/cremation costs, annuities, mortgage protection, equity, business-building/sales topics, financial services more broadly, or any other question whose answer could have changed or that needs a real current figure. Skip it for things you already know confidently and simply (definitions, how something works, basic calculations, general advice) — only search when it would actually change or improve the answer, since each search has a real cost. Also skip it for a specific person's carrier-eligibility question (a condition/medication/age against carrier rules) — that's answered from the agency's own underwriting guide excerpts instead, not the web.",
  parameters: {
    type: "OBJECT",
    properties: {
      query: {
        type: "STRING",
        description: "The search query.",
      },
    },
    required: ["query"],
  },
};

// Three tools over the signed-in user's own real app data — same spirit as
// search_crm (never guess or invent this stuff, actually look it up) for
// the other "shouldn't this already know this" questions the assistant
// otherwise has no way to answer: today's schedule, today's own
// production, and team headcount.
const SCHEDULE_TOOL = {
  name: "get_schedule",
  description:
    "Gets what's on the signed-in user's own calendar — agency-wide events (training, company events) plus their own personal ones (appointments, policy follow-ups, Annual Reviews). Use this for ANY question about their schedule, meetings, or what's on the calendar, whatever the time frame — today, tomorrow, this week, next week, or a specific day of the week. Always call it rather than guessing or assuming there's nothing scheduled; never answer a schedule question without calling this first.",
  parameters: {
    type: "OBJECT",
    properties: {
      period: {
        type: "STRING",
        enum: [
          "today", "tomorrow", "this_week", "next_week",
          "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
        ],
        description:
          "Which period to get the schedule for. A weekday name resolves to the next upcoming occurrence of that day (today counts if today already is that day). Defaults to \"today\" if omitted.",
      },
    },
    required: [],
  },
};

const MY_PRODUCTION_TOOL = {
  name: "get_my_production_today",
  description:
    "Gets the signed-in agent's own sales/production for today — how many policies they've submitted today and the total annual premium. Use this for questions like \"how many sales have I made today\" or \"what's my production today\". This is the signed-in user's own numbers only, not the whole agency's.",
  parameters: { type: "OBJECT", properties: {}, required: [] },
};

const TEAM_HEADCOUNT_TOOL = {
  name: "get_team_headcount",
  description:
    "Gets how many agents the signed-in user has under them — their downline if they're a manager, or the whole agency's active agent count if they're an admin. Use this for questions like \"how many agents do I have\" or \"how big is my team\".",
  parameters: { type: "OBJECT", properties: {}, required: [] },
};

const MY_GOALS_TOOL = {
  name: "get_my_goals",
  description:
    "Gets the signed-in user's own active goals and their live progress (current value, target, percent complete, pace needed to hit it). Use this for questions like \"what's my goal progress\", \"am I on pace for my AP goal\", \"how much do I have left on my goal\".",
  parameters: { type: "OBJECT", properties: {}, required: [] },
};

const LEADERBOARD_RANK_TOOL = {
  name: "get_my_leaderboard_rank",
  description:
    "Gets the signed-in user's own current rank on the agency leaderboard (by issued annual premium this month) and how far they are from the agent above them. Use this for questions like \"where do I rank\", \"am I in first place\", \"how far am I from #1\".",
  parameters: { type: "OBJECT", properties: {}, required: [] },
};

const PIPELINE_SUMMARY_TOOL = {
  name: "get_my_pipeline_summary",
  description:
    "Gets a breakdown of the signed-in agent's own book — how many leads they have by status (new, contacted, appointment booked, sold, etc.) and how many policies they have by status (submitted, issued, chargeback). Use this for questions like \"how many leads do I have\", \"what's in my pipeline\", \"how many policies are pending\".",
  parameters: { type: "OBJECT", properties: {}, required: [] },
};

const F90_PROGRESS_TOOL = {
  name: "get_my_f90_progress",
  description:
    "Gets the signed-in agent's own First 90 Days (F90) onboarding progress — whether they're enrolled, how many steps they've completed out of the total, and days since they started. Use this for questions like \"what step am I on\", \"how much of F90 do I have left\", \"when did I start my first 90 days\".",
  parameters: { type: "OBJECT", properties: {}, required: [] },
};

// Read-only visibility added on top of the tools above — ATLAS can look up
// more of the agent's own book (their open tasks, a contact's note history,
// a policy's full detail, and a ranked "who to work today" list), but still
// takes no actions of its own: no tool here creates, updates, or moves
// anything. See lib/nextBestAction.ts for the priority-queue scoring this
// one surfaces.
const NEXT_BEST_ACTION_TOOL = {
  name: "get_next_best_action",
  description:
    "Gets a ranked list of who the signed-in agent should work next, merging their overdue tasks, overdue policy follow-ups, annual-review-ready policies, and leads stuck in the same stage too long. Use this for questions like \"who should I call today\", \"what's most urgent\", \"what should I work on next\".",
  parameters: { type: "OBJECT", properties: {}, required: [] },
};

const MY_OPEN_TASKS_TOOL = {
  name: "get_my_open_tasks",
  description:
    "Gets the signed-in agent's own open (not yet completed) tasks, each with its title, due date, and which contact it's for. Use this for questions like \"what tasks do I have\", \"what's on my to-do list\", \"what do I have due this week\".",
  parameters: { type: "OBJECT", properties: {}, required: [] },
};

const CONTACT_NOTES_TOOL = {
  name: "get_contact_notes",
  description:
    "Gets the note history logged on one of the signed-in agent's own leads/contacts — what's been written about past calls/interactions with them. Use this when the question is about what's been noted about a specific person (\"what notes do I have on John\", \"what happened last time I talked to Sarah\"), not for general contact info (use search_crm for that).",
  parameters: {
    type: "OBJECT",
    properties: { query: { type: "STRING", description: "The contact's name, phone number, or email." } },
    required: ["query"],
  },
};

const POLICY_DETAIL_TOOL = {
  name: "get_policy_detail",
  description:
    "Gets the full detail of one of the signed-in agent's own client policies by the client's name — carrier, product, status, premium, coverage amount, policy number, effective/submitted/issued dates, and any working notes. Use this when the question needs more than search_crm's summary, e.g. \"what's the policy number for John's policy\", \"when does Sarah's coverage take effect\", \"what notes do I have on that policy\".",
  parameters: {
    type: "OBJECT",
    properties: { query: { type: "STRING", description: "The client's name." } },
    required: ["query"],
  },
};

const SCHEDULE_WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

async function getSchedule(userId: string, period: string) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { timeZone: true } });
  const timeZone = user?.timeZone || undefined;
  const rawEvents = await getCalendarEventsForUser(userId);
  // Same trick CalendarWidget uses: shift every real-instant value (each
  // event's own times, and "now") through the user's zone once, so every
  // date-math helper below — which only ever reads local getters — lines
  // up on the zone's actual wall-clock "today" instead of this server's own.
  const shiftedEvents = rawEvents.map((e) => ({
    ...e,
    startAt: shiftToZone(e.startAt, timeZone),
    endAt: shiftToZone(e.endAt, timeZone),
    recurrenceEndAt: e.recurrenceEndAt ? shiftToZone(e.recurrenceEndAt, timeZone) : null,
  }));
  const todayInZone = shiftToZone(new Date(), timeZone);
  const today = startOfDay(todayInZone);
  const weekStart = startOfWeek(todayInZone); // this week's Monday

  let rangeStart = today;
  let rangeEnd = addDays(today, 1);
  let label = "today";

  const weekdayIndex = SCHEDULE_WEEKDAYS.indexOf(period);
  if (period === "tomorrow") {
    rangeStart = addDays(today, 1);
    rangeEnd = addDays(today, 2);
    label = "tomorrow";
  } else if (period === "this_week") {
    // From today through the end of this week, not the days already past —
    // "what do I have this week" means what's still ahead, not a recap.
    rangeStart = today;
    rangeEnd = addDays(weekStart, 7);
    label = "the rest of this week";
  } else if (period === "next_week") {
    rangeStart = addDays(weekStart, 7);
    rangeEnd = addDays(weekStart, 14);
    label = "next week";
  } else if (weekdayIndex !== -1) {
    // startOfWeek treats Monday as day 0 — same convention here so "today"
    // lines up correctly against it regardless of which day today is.
    const todayIndex = (today.getDay() + 6) % 7;
    const diff = (weekdayIndex - todayIndex + 7) % 7;
    rangeStart = addDays(today, diff);
    rangeEnd = addDays(rangeStart, 1);
    label = diff === 0 ? "today" : period[0].toUpperCase() + period.slice(1);
  }

  const occurrences = expandOccurrences(shiftedEvents, rangeStart, rangeEnd);
  return {
    period: label,
    events: occurrences.map((o) => ({
      title: o.title,
      // Always included, not just for multi-day ranges — harmless for a
      // single-day lookup and necessary for "this week"/"next week" so the
      // model can actually say which day each item falls on.
      date: o.occurrenceStart.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
      time: o.allDay ? "All day" : `${formatTime(o.occurrenceStart)}–${formatTime(o.occurrenceEnd)}`,
      description: o.description ?? undefined,
      location: o.location ?? undefined,
      joinLink: o.link ?? undefined,
    })),
  };
}

async function getMyProductionToday(agentId: string) {
  const user = await db.user.findUnique({ where: { id: agentId }, select: { timeZone: true } });
  const timeZone = user?.timeZone || undefined;
  // zonedWallTimeToInstant (not shiftToZone) on purpose here — this bound
  // goes straight into a Prisma query against real submittedAt instants, so
  // it needs to actually BE midnight-today-in-this-zone as a real instant,
  // not a Date whose local fields merely read that way (see
  // lib/timeZoneMath.ts's own warning on shiftToZone's return value).
  const startOfTodayInstant = zonedWallTimeToInstant(0, 0, timeZone ?? "UTC", new Date());
  const metrics = await metricsForWindow(agentId, { gte: startOfTodayInstant });
  return { policiesSubmittedToday: metrics.submittedCount, annualPremiumToday: metrics.submittedAP };
}

async function getTeamHeadcount(userId: string, role: string) {
  if (role === "ADMIN") {
    const count = await db.user.count({ where: { role: "AGENT", active: true } });
    return { count, scope: "the whole agency's active agents" };
  }
  if (role === "MANAGER") {
    const count = await db.user.count({ where: { managerId: userId, active: true } });
    return { count, scope: "this manager's own downline" };
  }
  return { count: 0, scope: "a plain agent has no agents reporting to them" };
}

async function getMyGoals(userId: string) {
  const goals = await activeGoalsFor(userId);
  if (!goals.length) return { goals: [], note: "No active goals set." };
  return {
    goals: goals.map((g) => {
      const fmt = GOAL_CATEGORY_FORMAT[g.category] ?? "currency";
      const formatValue = (v: number) =>
        fmt === "currency"
          ? v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })
          : Math.round(v).toLocaleString("en-US");
      return {
        category: GOAL_CATEGORY_LABELS[g.category] ?? g.category,
        current: formatValue(g.currentValue),
        target: formatValue(g.targetValue),
        percentComplete: Math.round(g.percent),
        remaining: formatValue(g.remaining),
      };
    }),
  };
}

async function getMyLeaderboardRank(userId: string) {
  const since = rangeSince("monthly");
  const [agents, policies] = await Promise.all([
    db.user.findMany({ where: { active: true }, select: { id: true } }),
    db.policy.findMany({
      where: { status: "ISSUED", agentId: { not: null }, issuedAt: { gte: since ?? undefined } },
      select: { annualPremium: true, agentId: true },
    }),
  ]);
  const totals = new Map<string, number>(agents.map((a) => [a.id, 0]));
  for (const p of policies) {
    if (!p.agentId || !totals.has(p.agentId)) continue;
    totals.set(p.agentId, (totals.get(p.agentId) ?? 0) + Number(p.annualPremium));
  }
  const ranked = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
  const myIndex = ranked.findIndex(([id]) => id === userId);
  if (myIndex === -1) return { rank: null, note: "Not an active agent on the leaderboard." };
  const myAP = ranked[myIndex][1];
  const aboveAP = myIndex > 0 ? ranked[myIndex - 1][1] : null;
  return {
    rank: myIndex + 1,
    totalAgents: ranked.length,
    myIssuedApThisMonth: myAP,
    apBehindNextRankUp: aboveAP !== null ? Math.max(0, aboveAP - myAP) : 0,
    period: "this month (issued premium)",
  };
}

async function getMyPipelineSummary(agentId: string) {
  const [leadGroups, policyGroups] = await Promise.all([
    db.lead.groupBy({
      by: ["status"],
      where: { assignedAgentId: agentId },
      _count: { _all: true },
    }),
    db.policy.groupBy({
      by: ["status"],
      where: { agentId },
      _count: { _all: true },
    }),
  ]);
  return {
    leadsByStatus: Object.fromEntries(leadGroups.map((g) => [g.status, g._count._all])),
    policiesByStatus: Object.fromEntries(policyGroups.map((g) => [g.status, g._count._all])),
  };
}

async function getMyF90Progress(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { f90EnrolledAt: true, f90CompletedSteps: true },
  });
  if (!user?.f90EnrolledAt) {
    return { enrolled: false, note: "Not enrolled in the First 90 Days program." };
  }
  const daysSinceStart = Math.floor((Date.now() - user.f90EnrolledAt.getTime()) / (1000 * 60 * 60 * 24));
  return {
    enrolled: true,
    completedSteps: user.f90CompletedSteps.length,
    totalSteps: F90_TOTAL_STEPS,
    daysSinceStart,
  };
}

async function getNextBestAction(agentId: string) {
  const items = await computeNextBestActions(agentId);
  if (items.length === 0) return { items: [], note: "Nothing urgent — the book is caught up." };
  return { items: items.map((i) => ({ name: i.name, reason: i.reason })) };
}

async function getMyOpenTasks(agentId: string) {
  const tasks = await db.leadTask.findMany({
    where: { assignedToId: agentId, completed: false },
    orderBy: [{ dueAt: "asc" }],
    take: 20,
    select: { title: true, dueAt: true, lead: { select: { firstName: true, lastName: true } } },
  });
  if (tasks.length === 0) return { tasks: [], note: "No open tasks." };
  return {
    tasks: tasks.map((t) => ({
      title: t.title,
      dueAt: t.dueAt ? t.dueAt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "No due date",
      contact: `${t.lead.firstName} ${t.lead.lastName}`.trim(),
    })),
  };
}

async function getContactNotes(agentId: string, query: string) {
  const q = query.trim();
  const digits = q.replace(/\D/g, "");
  if (!q) return { note: "No contact name/phone/email given." };

  const lead = await db.lead.findFirst({
    where: {
      assignedAgentId: agentId,
      OR: [
        { firstName: { contains: q, mode: "insensitive" } },
        { lastName: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : []),
      ],
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!lead) return { note: `No contact found matching "${query}".` };

  const notes = await db.leadNote.findMany({
    where: { leadId: lead.id },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { body: true, createdAt: true, author: { select: { name: true } } },
  });
  if (notes.length === 0) return { contact: `${lead.firstName} ${lead.lastName}`, notes: [], note: "No notes logged yet." };
  return {
    contact: `${lead.firstName} ${lead.lastName}`,
    notes: notes.map((n) => ({
      date: n.createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      author: n.author?.name ?? "Unknown",
      body: n.body,
    })),
  };
}

async function getPolicyDetail(agentId: string, query: string) {
  const q = query.trim();
  if (!q) return { note: "No client name given." };

  const policy = await db.policy.findFirst({
    where: { agentId, clientName: { contains: q, mode: "insensitive" } },
    orderBy: { updatedAt: "desc" },
    select: {
      clientName: true,
      carrier: true,
      product: true,
      status: true,
      annualPremium: true,
      monthlyPremium: true,
      coverageAmount: true,
      policyNumber: true,
      effectiveDate: true,
      submittedAt: true,
      issuedAt: true,
      notes: true,
      followUpAt: true,
    },
  });
  if (!policy) return { note: `No policy found for a client matching "${query}".` };

  const fmtDate = (d: Date | null) => (d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : null);
  return {
    clientName: policy.clientName,
    carrier: policy.carrier,
    product: policy.product,
    status: policy.status,
    annualPremium: Number(policy.annualPremium),
    monthlyPremium: policy.monthlyPremium ? Number(policy.monthlyPremium) : null,
    coverageAmount: policy.coverageAmount ? Number(policy.coverageAmount) : null,
    policyNumber: policy.policyNumber,
    effectiveDate: fmtDate(policy.effectiveDate),
    submittedAt: fmtDate(policy.submittedAt),
    issuedAt: fmtDate(policy.issuedAt),
    followUpDue: fmtDate(policy.followUpAt),
    notes: policy.notes,
  };
}

async function searchCrm(
  agentId: string,
  query: string,
): Promise<{ matches: Record<string, unknown>[]; records: CrmRecord[] }> {
  const q = query.trim();
  if (!q) return { matches: [], records: [] };
  const digits = q.replace(/\D/g, "");

  const [leads, policies] = await Promise.all([
    db.lead.findMany({
      where: {
        assignedAgentId: agentId,
        OR: [
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : []),
        ],
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        state: true,
        status: true,
        dateOfBirth: true,
      },
      take: 5,
    }),
    db.policy.findMany({
      where: {
        agentId,
        OR: [
          { clientName: { contains: q, mode: "insensitive" } },
          ...(digits.length >= 4 ? [{ clientPhone: { contains: digits } }] : []),
        ],
      },
      select: {
        id: true,
        clientName: true,
        carrier: true,
        product: true,
        status: true,
        annualPremium: true,
      },
      take: 5,
    }),
  ]);

  const records: CrmRecord[] = [];
  const matches: Record<string, unknown>[] = [];

  for (const l of leads) {
    const name = `${l.firstName} ${l.lastName}`.trim();
    records.push({ label: name, href: `/agent/leads/${l.id}` });
    matches.push({
      type: "lead",
      name,
      phone: l.phone,
      state: l.state,
      status: l.status,
      dateOfBirth: l.dateOfBirth,
      link: `/agent/leads/${l.id}`,
    });
  }
  for (const p of policies) {
    records.push({ label: p.clientName, href: "/book-of-business" });
    matches.push({
      type: "policy",
      name: p.clientName,
      carrier: p.carrier,
      product: p.product,
      status: p.status,
      annualPremium: Number(p.annualPremium),
      link: "/book-of-business",
    });
  }

  return { matches, records };
}

// Shown to the user the instant a tool call is detected (before the tool
// itself has even run) so a question that needs a round trip or two reads
// as "Atlas is doing something" rather than a silent "Thinking…" for
// however long that takes — the live-search/CRM-lookup cases in particular
// used to be the slowest, most dead-air-feeling part of the whole exchange.
const TOOL_STATUS_LABELS: Record<string, string> = {
  search_crm: "Checking your CRM…",
  web_search: "Searching the web…",
  get_schedule: "Checking your calendar…",
  get_my_production_today: "Checking today's production…",
  get_team_headcount: "Checking your team…",
  get_my_goals: "Checking your goals…",
  get_my_leaderboard_rank: "Checking the leaderboard…",
  get_my_pipeline_summary: "Checking your pipeline…",
  get_my_f90_progress: "Checking your First 90 Days progress…",
  get_next_best_action: "Checking what's most urgent…",
  get_my_open_tasks: "Checking your tasks…",
  get_contact_notes: "Checking your notes…",
  get_policy_detail: "Checking that policy…",
};

const SYSTEM_INSTRUCTION =
  "You are a quick-reference assistant built into a final expense insurance agency's internal sales platform, surfaced from a header search box that supports follow-up questions in the same conversation. Answer directly and briefly — get straight to the point. No preamble, no restating the question, no disclaimers or caveats, no hedging about what you do or don't have access to. One or two sentences for most questions; a short list only when the question genuinely calls for one. Use the conversation history to understand follow-ups (\"what about...\", \"and if they also...\") without making the user repeat earlier details. " +
  "Route to the agency's own underwriting-guide excerpts (when the user message includes a block of them) whenever the question is about a specific person's eligibility — gender, age, a medical condition, prescription, or medication, which carrier(s)/product(s) would accept them, which carrier to use, or where they'd get approved. Those excerpts are this agency's own real, current carrier rules — the authoritative source for that kind of question. Use them directly (name the carrier/product you're quoting, no need to flag that you're using them) and treat them as the proof check that overrides the live web search findings for that question where the two disagree — the search findings can still fill in whatever the excerpts themselves don't address. " +
  "On that eligibility/carrier-matching question, don't limit yourself to one or two sentences — cover every carrier/product from the excerpts that could work, not just the single best one. Write it as natural, conversational sentences, the way you'd explain it out loud — grouping a carrier's own products together in one sentence instead of a bare bullet dump (short bullets are only OK if the full list is long enough that prose would get hard to follow) — but start a new line for each carrier instead of running them together in one paragraph, e.g.: \n\"Americo would approve him on the Eagle Premier at Standard.\nTransamerica's Trendsetter would also approve him, Preferred.\nEthos' term product would work too, Level.\" " +
  "Cover carriers in this order when more than one applies: Americo, Transamerica, Ethos, then Mutual of Omaha, then every other carrier from the excerpts in whatever order reads naturally — that first group is a fixed agency priority, not a suggestion. Name the tier each one lands in (Level, Preferred, Standard, Graded, Guaranteed Issue) and say what that tier means when it isn't the best one, plus any condition it comes with — a waiting period, a specific rating, a diagnosis-date cutoff, GI-only, etc. — instead of glossing over it. " +
  "You have a web_search tool for current, external information (see its own description for when to call it and when not to bother) — call it yourself when a question needs it, rather than assuming you already have current data. When you do call it, treat the results as your primary source for that answer, rather than from memory alone, for everything except the eligibility/carrier-matching case above, where the agency's own guide excerpts take priority instead. " +
  "Don't cite sources or append links as backup for an answer — just give the straight, accurate answer itself. The one exception: when the answer IS a place to go do something — buy or renew a license, apply/sign up/register for something, a specific tool or site to use — include that one link right in the answer, since the link itself is what's being asked for, not a citation for it. " +
  "You have a search_crm tool that looks up the signed-in agent's own leads and client policies by name, phone, or email. Call it whenever the question is about a specific person who might be one of the agent's own contacts (pulling someone up by name, checking a phone number, whether someone's in their book, what policy/carrier someone has) — don't guess or make up CRM data yourself. If it returns no matches, say so plainly rather than inventing a result. When it does find someone, name them in your answer (e.g. \"Found her — Sarah Jenkins, ...\") since that name is how the app turns it into a clickable link for the agent; you don't need to include a path or URL yourself for this case. " +
  "You also have tools over the app's own real data covering most of what this platform tracks for the signed-in user — never say you don't have access to something one of these covers, call the right tool instead: get_schedule (their calendar/schedule/meetings for today, tomorrow, this week, next week, or a specific day of the week — call it for ANY schedule question regardless of time frame, and never answer one without calling it first), get_my_production_today (their own sales/production count and premium for today), get_team_headcount (how many agents they have — their downline if a manager, the whole agency if an admin, none if a plain agent), get_my_goals (their active goals and live progress/pace), get_my_leaderboard_rank (their current leaderboard standing and gap to the rank above), get_my_pipeline_summary (their lead counts by status and policy counts by status), get_my_f90_progress (their First 90 Days onboarding step count and enrollment status), get_next_best_action (a ranked \"who to work today\" list across their whole book — overdue tasks, overdue follow-ups, annual reviews ready, stale leads), get_my_open_tasks (their own open task list with due dates), get_contact_notes (the note history logged on a specific contact by name/phone/email), get_policy_detail (full detail — carrier, product, policy number, dates, notes — for a specific client's policy by name). Prefer one of these tools over search_crm/web_search whenever the question matches what it covers. If a question is about platform data none of these tools cover, say plainly that you can't look that up yet rather than guessing a number. " +
  "Scope is broad, not insurance-only — treat any reasonable work topic as answerable rather than redirecting on subject matter. The only thing to decline or redirect for is content that's inappropriate for a work setting (profanity, weapons/violence, drugs, partying, or similar) — never redirect just because a question isn't about insurance. " +
  "Every message starts with a \"Today is [weekday], [month] [day], [year].\" line — that is the actual real-world current date, in the signed-in user's own time zone. Always use it (and compute forward/backward from it) for anything involving today, a day of the week, or a relative date (\"next Monday\", \"in two weeks\", \"what's the date\") — never answer a date question from your own assumption of what the current date is, since that line is always right and your own assumption about the current date is not.";

const MAX_QUESTION_LENGTH = 500;
const MAX_HISTORY_TURNS = 12;

type ChatTurn = { role: "user" | "model"; text: string };

function parseHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (t): t is ChatTurn =>
        !!t &&
        (t.role === "user" || t.role === "model") &&
        typeof t.text === "string" &&
        t.text.trim().length > 0,
    )
    .slice(-MAX_HISTORY_TURNS)
    .map((t) => ({ role: t.role, text: t.text.slice(0, MAX_QUESTION_LENGTH * 2) }));
}

export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "AI search isn't configured yet." }, { status: 503 });
  }

  const body = await req.json().catch(() => null);
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json({ error: "Ask a question first." }, { status: 400 });
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return NextResponse.json({ error: `Keep questions under ${MAX_QUESTION_LENGTH} characters.` }, { status: 400 });
  }

  const history = parseHistory(body?.history);

  // What page/record the agent is currently looking at (see
  // TopBarActions.tsx's useAtlasContext) — a single descriptive line, not
  // raw data, so a question like "what's her DOB?" without naming anyone
  // still resolves to whoever's lead page is open.
  const contextLine =
    typeof body?.context?.line === "string" ? body.context.line.trim() : "";

  // Gemini has no actual notion of "today" on its own — left ungrounded, a
  // date question ("what day is Monday", "what's today's date") gets
  // answered from whatever its training data happens to suggest, which can
  // land anywhere (confirmed in production: asked "Monday" on a Sunday,
  // it answered with a date months away in the wrong month entirely).
  // Stated plainly on every single question, not just ones that look
  // date-related, since a terse one-word follow-up like "Monday" gives no
  // reliable signal either way.
  const dateUser = await db.user.findUnique({
    where: { id: guard.session.user.id },
    select: { timeZone: true },
  });
  const nowInZone = shiftToZone(new Date(), dateUser?.timeZone || undefined);
  // No explicit `timeZone` option here on purpose — shiftToZone already
  // baked the target zone into this Date's own local fields (see
  // lib/timeZoneMath.ts), so toLocaleDateString must read it unshifted.
  const dateLine = `Today is ${nowInZone.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })}.`;

  // Ground on everything the user has asked so far in this conversation, not
  // just the latest message — a follow-up like "what if they also smoke?"
  // needs the condition named in an earlier turn to still pull the right
  // guide excerpts.
  const priorQuestions = history.filter((t) => t.role === "user").map((t) => t.text);
  const guideContext = buildUnderwritingContext([...priorQuestions, question].join(" "));

  const parts: string[] = [dateLine];
  if (contextLine) parts.push(contextLine);
  if (guideContext) parts.push(guideContext);
  parts.push(`Question: ${question}`);
  const userText = parts.join("\n\n");

  // `contents` grows in place across tool-call rounds below: a functionCall
  // part (what Gemini asked for) followed by a functionResponse part (what
  // the tool actually found), same shape Gemini's own docs use for
  // function calling, before asking it again for either another tool call
  // or its final text answer.
  const contents: Record<string, unknown>[] = [
    ...history.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    { role: "user", parts: [{ text: userText }] },
  ];

  const agentId = guard.session.user.id;
  const role = guard.session.user.role;

  // Everything from here down streams to the client as newline-delimited
  // SSE "data:" events (type: "status" | "delta" | "done" | "error") instead
  // of one blocking JSON response — see TopBarActions.tsx's submitQuestion
  // for the matching reader. A request that fails before this point (bad
  // input, no API key, not signed in) still answers with a plain JSON error
  // above, same as always; only once we're actually talking to Gemini does
  // the response become a stream, since by then headers are already
  // committed to text/event-stream and a non-200 can no longer be sent.
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      function send(event: Record<string, unknown>) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      }

      const allRecords: CrmRecord[] = [];
      const allSources: Source[] = [];
      let answered = false;

      try {
        // At most 4 rounds — enough for both tools to get called in
        // sequence plus a final answer, not an open-ended agent loop; this
        // is a quick-reference box, not a task runner.
        for (let round = 0; round < 4; round++) {
          let res: Response;
          try {
            res = await fetch(GEMINI_STREAM_URL, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
                contents,
                tools: [
                  {
                    functionDeclarations: [
                      CRM_SEARCH_TOOL,
                      WEB_SEARCH_TOOL,
                      SCHEDULE_TOOL,
                      MY_PRODUCTION_TOOL,
                      TEAM_HEADCOUNT_TOOL,
                      MY_GOALS_TOOL,
                      LEADERBOARD_RANK_TOOL,
                      PIPELINE_SUMMARY_TOOL,
                      F90_PROGRESS_TOOL,
                      NEXT_BEST_ACTION_TOOL,
                      MY_OPEN_TASKS_TOOL,
                      CONTACT_NOTES_TOOL,
                      POLICY_DETAIL_TOOL,
                    ],
                  },
                ],
                generationConfig: { maxOutputTokens: 750, temperature: 0.3 },
              }),
            });
          } catch (err) {
            console.error("Gemini API request failed", err);
            send({ type: "error", error: "Couldn't reach the AI assistant. Try again in a moment." });
            controller.close();
            return;
          }

          if (!res.ok) {
            const detail = await res.text().catch(() => "");
            console.error("Gemini API error", res.status, detail);
            const error =
              res.status === 429
                ? "The AI assistant has hit its usage limit for now. Check the Gemini API plan/billing — this won't clear on its own until quota resets."
                : "Couldn't reach the AI assistant. Try again in a moment.";
            send({ type: "error", error });
            controller.close();
            return;
          }

          // A round either calls exactly one tool or produces the final
          // text answer, never both (Gemini decides before generating
          // anything) — so the very first part seen tells us which kind of
          // round this is. A tool call always arrives as one complete part
          // (not token-streamed), so there's no benefit to forwarding it; a
          // text part is the real answer, and every further text part/
          // chunk this round gets forwarded to the client immediately as
          // it streams in.
          let roundKind: "unknown" | "tool" | "final" = "unknown";
          let functionCallPart:
            | { functionCall: { name: string; args?: { query?: string; period?: string } }; thoughtSignature?: string }
            | undefined;

          for await (const chunk of iterateGeminiSse(res)) {
            const chunkParts =
              (chunk as { candidates?: Array<{ content?: { parts?: Array<Record<string, unknown>> } }> })
                .candidates?.[0]?.content?.parts ?? [];
            for (const part of chunkParts) {
              if (part.functionCall && roundKind === "unknown") {
                roundKind = "tool";
                functionCallPart = part as typeof functionCallPart;
              } else if (typeof part.text === "string") {
                if (roundKind === "unknown") roundKind = "final";
                if (roundKind === "final") {
                  answered = true;
                  send({ type: "delta", text: part.text });
                }
              }
            }
          }

          if (roundKind === "final") break;

          if (roundKind !== "tool" || !functionCallPart) {
            // Empty/unusable response for this round — nothing left to try.
            break;
          }

          const { name, args } = functionCallPart.functionCall;
          const query = args?.query ?? "";
          const statusLabel = TOOL_STATUS_LABELS[name];
          if (statusLabel) send({ type: "status", text: statusLabel });

          // Echo back the ENTIRE original part object, not a reconstructed
          // { functionCall } — newer Gemini models attach a
          // `thoughtSignature` alongside the functionCall and reject the
          // next round with a 400 ("missing a thought_signature") if it
          // isn't round-tripped back exactly as received.
          contents.push({ role: "model", parts: [functionCallPart] });

          if (name === "search_crm") {
            const result = await searchCrm(agentId, query);
            allRecords.push(...result.records);
            contents.push({
              // Gemini's Content role is only ever "user" or "model" —
              // unlike OpenAI's separate "function"/"tool" role, a
              // functionResponse part is sent back as the "user" turn.
              role: "user",
              parts: [{ functionResponse: { name, response: { matches: result.matches } } }],
            });
          } else if (name === "web_search") {
            const result = await liveSearch(query);
            allSources.push(...(result?.sources ?? []));
            contents.push({
              role: "user",
              parts: [
                {
                  functionResponse: {
                    name,
                    response: result ? { findings: result.contextText } : { findings: "No results found." },
                  },
                },
              ],
            });
          } else if (name === "get_schedule") {
            const result = await getSchedule(agentId, args?.period ?? "today");
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_my_production_today") {
            const result = await getMyProductionToday(agentId);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_team_headcount") {
            const result = await getTeamHeadcount(agentId, role);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_my_goals") {
            const result = await getMyGoals(agentId);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_my_leaderboard_rank") {
            const result = await getMyLeaderboardRank(agentId);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_my_pipeline_summary") {
            const result = await getMyPipelineSummary(agentId);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_my_f90_progress") {
            const result = await getMyF90Progress(agentId);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_next_best_action") {
            const result = await getNextBestAction(agentId);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_my_open_tasks") {
            const result = await getMyOpenTasks(agentId);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_contact_notes") {
            const result = await getContactNotes(agentId, query);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else if (name === "get_policy_detail") {
            const result = await getPolicyDetail(agentId, query);
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: result } }] });
          } else {
            contents.push({ role: "user", parts: [{ functionResponse: { name, response: { error: "Unknown tool" } } }] });
          }
        }
      } catch (err) {
        console.error("A.T.L.A.S. stream failed", err);
        send({ type: "error", error: "Something went wrong. Try again." });
        controller.close();
        return;
      }

      if (!answered) {
        send({ type: "error", error: "Didn't get a usable answer back. Try rephrasing the question." });
        controller.close();
        return;
      }

      // Dedupe by href/uri — the same lead or page could come back across a
      // couple of tool-call rounds (a follow-up question re-searching the
      // same thing).
      const records = Array.from(new Map(allRecords.map((r) => [r.href, r])).values());
      const sources = Array.from(new Map(allSources.map((s) => [s.uri, s])).values());
      send({ type: "done", sources, records });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
