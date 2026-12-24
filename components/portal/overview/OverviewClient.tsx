"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import {
  GripVertical,
  Eye,
  EyeOff,
  LayoutGrid,
  Check,
  FilePlus2,
  Gauge,
} from "lucide-react";
import { PageHeading } from "@/components/portal/PageHeading";
import { RoutingNumberButton } from "@/components/portal/RoutingNumberButton";
import { AnnouncementsCarousel } from "@/components/portal/overview/AnnouncementsCarousel";
import { HallOfFameCard } from "@/components/portal/overview/HallOfFameCard";
import { BonusVolumeCard } from "@/components/portal/overview/BonusVolumeCard";
import { PromotionCard } from "@/components/portal/overview/PromotionCard";
import { GoalsMiniWidget } from "@/components/portal/overview/GoalsMiniWidget";
import type { PromotionStatus } from "@/lib/promotionTracker";
import { CalendarWidget } from "@/components/portal/overview/CalendarWidget";
import { CarrierWritingNumbersWidget } from "@/components/portal/overview/CarrierWritingNumbersWidget";
import { TeamChatWidget } from "@/components/portal/overview/TeamChatWidget";
import { MiniLeaderboard } from "@/components/portal/overview/MiniLeaderboard";
import { NewTrainingWidget } from "@/components/portal/overview/NewTrainingWidget";
import { RecruitingRadarWidget } from "@/components/portal/overview/RecruitingRadarWidget";
import { UnderwritingGenieMini } from "@/components/portal/overview/UnderwritingGenieMini";
import { AtlasHudWidget } from "@/components/portal/overview/AtlasHudWidget";
import {
  SubtitleEditor,
  subtitleClassName,
  subtitleStyle,
  type Subtitle,
} from "@/components/portal/overview/SubtitleEditor";
import { DEFAULT_OVERVIEW_SUBTITLE_TEXT } from "@/lib/overviewSubtitle";
import { Skeleton } from "@/components/ui/Skeleton";

type LayoutWidget = {
  id: string;
  label: string;
  order: number;
  enabled: boolean;
};

// Every tile that spans the grid's full row width wherever it lands,
// rather than sharing a row with others — currently both full-width tiles
// default next to each other (calendar, then this one right under it) but
// each stays independently reorderable like every other tile.
const FULL_WIDTH_WIDGET_IDS = new Set(["calendar", "carrierWritingNumbers"]);

const DEFAULT_SUBTITLE: Subtitle = {
  text: DEFAULT_OVERVIEW_SUBTITLE_TEXT,
  color: "GRAY",
  bold: false,
};

type NextBestActionKind = "taskOverdue" | "taskDueToday" | "followUpOverdue" | "annualReview" | "staleLead";

type OverviewTodo =
  | { kind: NextBestActionKind; text: string; href: string }
  | { kind: "meeting"; text: string; href: string; startAt: string };

// Urgent/overdue items read red, due-today amber, annual review teal, a
// stale lead the agency's own copper gradient (same hierarchy as the
// Next Best Action scoring itself) — "meeting" falls back to the plain,
// non-bold copper gradient text the old agency-subtitle line always used.
const TODO_CLASS_NAME: Record<OverviewTodo["kind"], string> = {
  taskOverdue: "text-red-light font-bold",
  followUpOverdue: "text-red-light font-bold",
  taskDueToday: "text-amber font-bold",
  annualReview: "text-teal-light font-bold",
  staleLead: "metal-copper-text font-bold",
  meeting: "metal-copper-text",
};

function todoClassName(kind: OverviewTodo["kind"]) {
  return TODO_CLASS_NAME[kind];
}

function formatMeetingTime(iso: string, timeZone?: string) {
  return new Date(iso).toLocaleString("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

type OverviewData = {
  messages: {
    id: string;
    body: string;
    authorName: string;
    authorProfileImageUrl: string | null;
    createdAt: string;
    channelName: string;
    channelSlug: string;
  }[];
  newLessons: { id: string; title: string; moduleTitle: string }[];
  overviewSubtitle: Subtitle;
  todo: OverviewTodo | null;
  hallOfFame: {
    personal: { issuedAP: number; targetAP: number };
    health: { issuedAP: number; targetAP: number };
    annuity: { issuedAP: number; targetAP: number };
  };
  bonusVolume: { issuedAP: number; persistencyPct: number | null };
  promotion: PromotionStatus;
  layout: LayoutWidget[];
};

function WidgetContent({
  id,
  data,
  trainingHref,
}: {
  id: string;
  data: OverviewData;
  trainingHref: string;
}) {
  switch (id) {
    case "hallOfFame":
      return (
        <HallOfFameCard
          personal={data.hallOfFame.personal}
          health={data.hallOfFame.health}
          annuity={data.hallOfFame.annuity}
        />
      );
    case "bonusVolume":
      return (
        <BonusVolumeCard
          issuedAP={data.bonusVolume.issuedAP}
          persistencyPct={data.bonusVolume.persistencyPct}
        />
      );
    case "promotion":
      return <PromotionCard promotion={data.promotion} />;
    case "goals":
      return <GoalsMiniWidget />;
    case "calendar":
      return <CalendarWidget />;
    case "carrierWritingNumbers":
      return <CarrierWritingNumbersWidget />;
    case "teamChat":
      return <TeamChatWidget messages={data.messages} />;
    case "leaderboard":
      return <MiniLeaderboard />;
    case "newTraining":
      return (
        <NewTrainingWidget
          lessons={data.newLessons}
          trainingHref={trainingHref}
        />
      );
    case "recruitingRadar":
      return <RecruitingRadarWidget />;
    case "underwritingGenie":
      return <UnderwritingGenieMini />;
    case "atlas":
      return <AtlasHudWidget />;
    default:
      return null;
  }
}

/** Edit-mode wrapper for one grid tile — a drag handle to reorder it and an
 *  eye toggle to show/hide it, overlaid on the real widget underneath
 *  (dimmed while hidden) rather than replacing it with some abstracted
 *  settings-list row, so the admin is reordering the actual page. */
function EditableTile({
  widget,
  onToggle,
  children,
  spanFull = false,
}: {
  widget: LayoutWidget;
  onToggle: () => void;
  children: React.ReactNode;
  // The calendar tile — spans every column of the grid it's dropped into,
  // same as it does outside edit mode (see the plain render path below),
  // so dragging it around doesn't shrink it down to a single column's width.
  spanFull?: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`relative ${spanFull ? "sm:col-span-2 lg:col-span-3" : ""}`}
    >
      <div className={widget.enabled ? "" : "opacity-40"}>{children}</div>
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
        <button
          type="button"
          onClick={onToggle}
          aria-label={
            widget.enabled ? `Hide ${widget.label}` : `Show ${widget.label}`
          }
          title={widget.enabled ? "Hide" : "Show"}
          className="flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70"
        >
          {widget.enabled ? (
            <Eye className="h-3.5 w-3.5" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          )}
        </button>
        <span
          {...attributes}
          {...listeners}
          title="Drag to reorder"
          className="flex h-6 w-6 cursor-grab touch-none items-center justify-center rounded-full bg-black/50 text-white active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </span>
      </div>
    </div>
  );
}

export function OverviewClient() {
  const { data: session } = useSession();
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [timeZone, setTimeZone] = useState<string | undefined>(undefined);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor),
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/api/portal/overview")
      .then(async (res) => {
        if (!res.ok) throw new Error(`Failed to load (${res.status})`);
        return res.json();
      })
      .then((d) => !cancelled && setData(d))
      .catch(
        (err) =>
          !cancelled &&
          setError(err instanceof Error ? err.message : "Failed to load."),
      );
    return () => {
      cancelled = true;
    };
  }, []);

  // Only fetched when it's actually needed for the "next meeting" line
  // below — the two other todo kinds (and the plain agency subtitle) have
  // no time to format, so there's no reason to ask for this otherwise.
  useEffect(() => {
    if (data?.todo?.kind !== "meeting") return;
    let cancelled = false;
    fetch("/api/profile")
      .then((res) => res.json())
      .then((d) => !cancelled && setTimeZone(d?.profile?.timeZone || undefined))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [data?.todo?.kind]);

  const isAdmin = session?.user.role === "ADMIN";
  const name = session?.user.name?.split(" ")[0] ?? "there";
  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
  const trainingHref =
    session?.user.role === "ADMIN" ? "/admin/training" : "/agent/training";
  const subtitle = data?.overviewSubtitle ?? DEFAULT_SUBTITLE;

  async function toggleWidget(id: string, enabled: boolean) {
    setData((d) =>
      d
        ? {
            ...d,
            layout: d.layout.map((w) => (w.id === id ? { ...w, enabled } : w)),
          }
        : d,
    );
    await fetch("/api/admin/overview-layout", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, enabled }),
    });
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!data || !over || active.id === over.id) return;
    const ids = data.layout.map((w) => w.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = [...data.layout];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    setData({ ...data, layout: reordered.map((w, i) => ({ ...w, order: i })) });
    await fetch("/api/admin/overview-layout", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorder: reordered.map((w) => w.id) }),
    });
  }

  return (
    <div>
      <PageHeading slug="agent-accelerator" alt="Agent Accelerator" />

      <div className="mb-4 flex flex-col items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-condensed metal-copper-text mb-1.5 text-[11px] font-bold tracking-[0.18em] uppercase">
            {today}
          </p>
          <h1 className="font-condensed text-2xl font-extrabold tracking-wide text-white uppercase sm:text-[28px] lg:text-[32px]">
            Welcome back, {name}
          </h1>
          <div className="mt-1.5 flex items-start gap-1.5">
            {data?.todo ? (
              <Link
                href={data.todo.href}
                className={`text-sm hover:underline ${todoClassName(data.todo.kind)}`}
              >
                {data.todo.kind === "meeting"
                  ? `${data.todo.text} — ${formatMeetingTime(data.todo.startAt, timeZone)}`
                  : data.todo.text}
              </Link>
            ) : (
              <p
                className={`text-sm ${subtitleClassName(subtitle.color, subtitle.bold)}`}
                style={subtitleStyle(subtitle.color)}
              >
                {subtitle.text}
              </p>
            )}
            {isAdmin && data && (
              <SubtitleEditor
                current={subtitle}
                onSaved={(next) =>
                  setData((d) => (d ? { ...d, overviewSubtitle: next } : d))
                }
              />
            )}
          </div>
        </div>
        <div className="flex w-full flex-wrap items-start gap-2 sm:w-auto sm:shrink-0 sm:flex-nowrap">
          {isAdmin && data && (
            <>
              <RoutingNumberButton />
              <button
                type="button"
                onClick={() => setEditing((e) => !e)}
                className={`font-condensed flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-bold tracking-wide uppercase transition-colors ${
                  editing
                    ? "border-copper-dim-gradient bg-surface2 text-white"
                    : "border-border text-muted hover:text-foreground"
                }`}
              >
                {editing ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <LayoutGrid className="h-3.5 w-3.5" />
                )}
                {editing ? "Done" : "Edit Layout"}
              </button>
            </>
          )}
          {/* Moved here from the sidebar's "Sell" section — same audience
              (manager/agent, not admin) it was already scoped to there.
              Deliberately not the shared Button component: its variants each
              bake in their own background/text classes, and this codebase's
              cn() is plain clsx (no tailwind-merge), so layering bg-white/
              text-background on top of a variant's own background/color
              classes would leave which one wins to Tailwind's generated
              stylesheet order rather than anything predictable here. */}
          {!isAdmin && (
            <div className="flex w-full flex-col items-start gap-2 sm:w-auto sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/agent/kpi-tracker"
                  className="font-condensed inline-flex shrink-0 items-center gap-2 rounded-full border border-border px-4 py-2 text-[13px] font-bold tracking-[0.08em] text-foreground uppercase transition-colors hover:border-copper-dim-gradient hover:text-white"
                >
                  <Gauge className="h-4 w-4" />
                  KPI Tracker
                </Link>
                <Link
                  href="/submit-policy"
                  // sm:mr-3.5 (14px) centers this under the top bar's 4-icon
                  // cluster (QuickLinks/theme/Bell/avatar, 176px wide total at
                  // lg+) rather than sitting flush with its right edge — both
                  // are inset the same lg:px-10 from the viewport, so this is
                  // a fixed offset, not something that needs to track the
                  // cluster at runtime. Unset below sm: that cluster isn't
                  // shown there (TopBarActions keeps just the bell), so the
                  // nudge has nothing to line up with.
                  className="font-condensed inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-bold tracking-[0.08em] text-background uppercase transition-opacity hover:opacity-90 sm:mr-3.5"
                >
                  <FilePlus2 className="h-4 w-4" />
                  Submit Policy
                </Link>
              </div>
              <RoutingNumberButton />
            </div>
          )}
        </div>
      </div>

      <AnnouncementsCarousel />

      {error ? (
        <p className="text-sm text-red-light">{error}</p>
      ) : !data ? (
        <Skeleton rows={6} rowHeight={160} cols={3} />
      ) : editing ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext
            items={data.layout.map((w) => w.id)}
            strategy={rectSortingStrategy}
          >
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {data.layout.map((widget) => (
                <EditableTile
                  key={widget.id}
                  widget={widget}
                  onToggle={() => toggleWidget(widget.id, !widget.enabled)}
                  spanFull={FULL_WIDTH_WIDGET_IDS.has(widget.id)}
                >
                  <WidgetContent
                    id={widget.id}
                    data={data}
                    trainingHref={trainingHref}
                  />
                </EditableTile>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.layout
            .filter((w) => w.enabled)
            .map((widget) => (
              <div
                key={widget.id}
                className={
                  FULL_WIDTH_WIDGET_IDS.has(widget.id)
                    ? "sm:col-span-2 lg:col-span-3"
                    : undefined
                }
              >
                <WidgetContent
                  id={widget.id}
                  data={data}
                  trainingHref={trainingHref}
                />
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
