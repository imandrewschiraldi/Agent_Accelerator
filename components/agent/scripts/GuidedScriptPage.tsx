"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ExternalLink, Loader2, Pencil, RotateCcw, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ScriptSetupDrawer, fieldsFromContact, type ScriptFieldValues } from "./ScriptSetupDrawer";
import { ScriptSectionAccordion } from "./ScriptSectionAccordion";
import { ObjectionsModal } from "./ObjectionsModal";
import { ObjectionsTab } from "./ObjectionsTab";
import { ScriptReviewModal, type DirtyBlock, type DirtySection, type DirtyObjection } from "./ScriptReviewModal";
import type { ApiScriptBlock, ApiScriptType, LeadForScript, ScriptsApiResponse } from "./types";
import type { ScriptFillValues } from "@/lib/scripts/interpolate";
import styles from "./salesScript.module.css";
import { cn } from "@/lib/cn";

const OBJECTIONS_KEY = "__objections__";

export function GuidedScriptPage({
  agentName,
  agentPhone,
  isAdmin,
  lead,
}: {
  agentName: string;
  agentPhone: string | null;
  isAdmin: boolean;
  lead: LeadForScript;
}) {
  const [data, setData] = useState<ScriptsApiResponse | null>(null);
  const [original, setOriginal] = useState<ScriptsApiResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupOpen, setSetupOpen] = useState(false);
  const [fieldValues, setFieldValues] = useState<ScriptFieldValues | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [openIdByType, setOpenIdByType] = useState<Record<string, string | null>>({});
  const [doneIds, setDoneIds] = useState<Set<string>>(new Set());
  const [objectionsModalKey, setObjectionsModalKey] = useState<string | null>(null);

  const [editMode, setEditMode] = useState(false);
  const [dirtyBlocks, setDirtyBlocks] = useState<Map<string, Partial<ApiScriptBlock>>>(new Map());
  const [dirtySections, setDirtySections] = useState<Map<string, string>>(new Map());
  const [showReview, setShowReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/agent/scripts")
      .then((r) => {
        if (!r.ok) throw new Error("Failed to load scripts");
        return r.json();
      })
      .then((json: ScriptsApiResponse) => {
        setData(json);
        setOriginal(JSON.parse(JSON.stringify(json)));
        setActiveKey(json.scriptTypes[0]?.id ?? null);
        // A contact linked in from the Contacts page (or a lead's own
        // detail page) already has everything the setup drawer would ask
        // for — skip it entirely instead of making the agent click through
        // a drawer that's just going to restate it. Otherwise the drawer
        // stays closed until the agent explicitly clicks "Set Up The
        // Call" — it no longer auto-opens on load.
        if (lead) {
          setFieldValues(fieldsFromContact(lead));
        }
        setLoading(false);
      })
      .catch(() => setLoadError("Couldn't load the scripts. Try refreshing the page."));
    // `lead` is a one-time server prop for this page load, not live state —
    // deliberately excluded so this only ever runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fillValues: ScriptFillValues = useMemo(() => {
    if (!fieldValues) return { agentName, agentPhone: agentPhone ?? undefined };
    const clientFullName = [fieldValues.clientFirstName, fieldValues.clientLastName]
      .filter(Boolean)
      .join(" ");
    return {
      clientFirstName: fieldValues.clientFirstName || undefined,
      clientFullName: clientFullName || undefined,
      clientState: fieldValues.state || undefined,
      beneficiaryName: fieldValues.beneficiary || undefined,
      agentName,
      agentPhone: agentPhone ?? undefined,
    };
  }, [fieldValues, agentName, agentPhone]);

  function handleEditBlock(blockId: string, patch: Partial<ApiScriptBlock>) {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        scriptTypes: prev.scriptTypes.map((t) => ({
          ...t,
          sections: t.sections.map((s) => ({
            ...s,
            blocks: s.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
          })),
        })),
      };
    });
    setDirtyBlocks((prev) => {
      const next = new Map(prev);
      next.set(blockId, { ...next.get(blockId), ...patch });
      return next;
    });
  }

  function handleEditSectionTitle(sectionId: string, title: string) {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        scriptTypes: prev.scriptTypes.map((t) => ({
          ...t,
          sections: t.sections.map((s) => (s.id === sectionId ? { ...s, title } : s)),
        })),
      };
    });
    setDirtySections((prev) => new Map(prev).set(sectionId, title));
  }

  const dirtyCount = dirtyBlocks.size + dirtySections.size;

  function handleNewCall() {
    if (doneIds.size > 0 || fieldValues) {
      const ok = window.confirm("Start a new call? This clears the current client's info and section progress.");
      if (!ok) return;
    }
    setFieldValues(null);
    setDoneIds(new Set());
    setOpenIdByType({});
  }

  const diffForReview = useMemo((): {
    blocks: DirtyBlock[];
    sections: DirtySection[];
    objections: DirtyObjection[];
  } => {
    if (!original) return { blocks: [], sections: [], objections: [] };
    const originalBlockById = new Map<string, ApiScriptBlock>();
    const sectionTitleById = new Map<string, string>();
    for (const t of original.scriptTypes) {
      for (const s of t.sections) {
        sectionTitleById.set(s.id, s.title);
        for (const b of s.blocks) originalBlockById.set(b.id, b);
      }
    }
    const blocks: DirtyBlock[] = Array.from(dirtyBlocks.entries()).map(([id, patch]) => {
      const before = originalBlockById.get(id);
      return {
        id,
        kind: before?.kind ?? "",
        before: before?.html ?? before?.text ?? JSON.stringify(before?.items ?? before?.heading ?? ""),
        after: patch.html ?? patch.text ?? JSON.stringify(patch.items ?? patch.heading ?? ""),
      };
    });
    const sections: DirtySection[] = Array.from(dirtySections.entries()).map(([id, title]) => ({
      id,
      before: sectionTitleById.get(id) ?? "",
      after: title,
    }));
    return { blocks, sections, objections: [] };
  }, [original, dirtyBlocks, dirtySections]);

  async function handlePublish() {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/admin/scripts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          blocks: Array.from(dirtyBlocks.entries()).map(([id, patch]) => ({ id, ...patch })),
          sections: Array.from(dirtySections.entries()).map(([id, title]) => ({ id, title })),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Save failed");
      }
      setOriginal(JSON.parse(JSON.stringify(data)));
      setDirtyBlocks(new Map());
      setDirtySections(new Map());
      setShowReview(false);
      setEditMode(false);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  if (loadError) {
    return <p className="py-10 text-center text-sm text-red">{loadError}</p>;
  }
  if (loading || !data) {
    return (
      <div className="flex items-center justify-center py-20 text-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const activeType: ApiScriptType | undefined = data.scriptTypes.find((t) => t.id === activeKey);
  // `??` can't tell "never opened" from "user explicitly closed it" — both
  // read as nullish, so closing the first section (its initial default)
  // immediately fell back to reopening it. Checking `in` first disambiguates.
  const openId = activeType
    ? activeType.id in openIdByType
      ? openIdByType[activeType.id]
      : (activeType.sections[0]?.id ?? null)
    : null;
  const progressSections = activeKey !== OBJECTIONS_KEY ? (activeType?.sections ?? []) : [];
  const progressDone = progressSections.filter((s) => doneIds.has(s.id)).length;
  const progressPct = progressSections.length > 0 ? Math.round((progressDone / progressSections.length) * 100) : 0;

  return (
    // Scripts is on FULL_BLEED_PREFIXES (lib/fullBleedRoutes.ts), so
    // AppShell's own card padding is skipped for this route — these
    // negative margins cancel `main`'s own base padding instead (same
    // pattern as app/(portal)/leaderboard/page.tsx), so the header/line
    // below actually reach the card's rounded edges rather than stopping
    // at its normal inset.
    <div data-tour="embedded-tool" className={cn(styles.wrap, "-mx-4 -mt-2 -mb-8 sm:-mx-6 lg:-mx-10")}>
      {/* Open in New Tab (left) / logo (center) / New Call + progress bar
          (right), one row — Scripts is on HeaderDivider/TopBarActions'
          NO_OUTER_LINE_PREFIXES list, so there's no Ask A.T.L.A.S./bell/
          avatar row or shell copper line to share this space with. */}
      <div className={styles["page-header"]}>
        <div className={styles["page-header-left"]}>
          <a
            className={styles["open-new-tab-btn"]}
            href="/scripts"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink />
            Open in New Tab
          </a>
        </div>
        <Image
          src="/headings/scripts.png"
          alt="Sales Scripts"
          width={521}
          height={35}
          className={cn(styles["page-header-logo"], "h-[17px] w-auto lg:h-[26px]")}
          priority
        />
        <div className={styles["page-header-right"]}>
          <button type="button" onClick={handleNewCall} className={styles["restart-btn"]}>
            <RotateCcw className="h-3.5 w-3.5" />
            New Call
          </button>
          {progressSections.length > 0 && (
            <div className={styles["bar-wrap"]} title={`${progressDone} of ${progressSections.length} sections done`}>
              <div className={styles["bar-bg"]}>
                <div className={styles["bar-fill"]} style={{ width: `${progressPct}%` }} />
              </div>
              <span className={styles["bar-pct"]}>{progressPct}%</span>
            </div>
          )}
        </div>
      </div>
      <div className={cn(styles["page-header-line"], "metal-copper-line")} />

      <div className={styles.content}>
      <div className={styles["selector-wrap"]}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className={styles["selector-label"]}>Select Script</div>
          <div className={styles["header-actions"]}>
            <button type="button" onClick={() => setSetupOpen(true)} className={styles["setup-btn"]}>
              <UserPlus className="h-3.5 w-3.5" />
              Set Up The Call
            </button>
            {isAdmin && activeKey !== OBJECTIONS_KEY && (
              <button type="button" onClick={() => setEditMode((v) => !v)} className={styles["restart-btn"]}>
                {editMode ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                {editMode ? "Exit Edit" : "Edit Script"}
              </button>
            )}
          </div>
        </div>
        <div className={styles["selector-btns"]}>
          {data.scriptTypes.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveKey(t.id)}
              className={cn(styles["sel-btn"], activeKey === t.id && styles.active)}
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setActiveKey(OBJECTIONS_KEY)}
            className={cn(styles["sel-btn"], styles["sel-btn-obj"], activeKey === OBJECTIONS_KEY && styles.active)}
          >
            Objections
          </button>
        </div>
      </div>

      {activeKey === OBJECTIONS_KEY ? (
        <ObjectionsTab objections={data.objections} />
      ) : (
        activeType && (
          <>
            <div className={styles["dial-card"]}>
              <h2>{activeType.heading}</h2>
              <div className={styles["card-mindset"]}>
                <strong>Mindset:</strong> {activeType.mindset}
              </div>
              <div className={styles["card-legend"]}>
                <span className={styles["leg-item"]}>
                  <span className={styles["leg-dot"]} style={{ background: "var(--copper)" }} />
                  <span className={styles["leg-pause"]}>....</span> = Slight pause
                </span>
                <span className={styles["leg-item"]}>
                  <span className={styles["leg-dot"]} style={{ background: "var(--gold)" }} />
                  <strong className={styles["leg-gold"]}>Gold</strong> = Power question
                </span>
                <span className={styles["leg-item"]}>
                  <span className={styles["leg-dot"]} style={{ background: "#20b2aa" }} />
                  <strong className={styles["leg-teal"]}>Teal</strong> = Agent note only
                </span>
                <span className={styles["leg-item"]}>
                  <span className={styles["leg-dot"]} style={{ background: "var(--green)" }} />
                  <strong style={{ color: "var(--green)" }}>Green</strong> = Call conditions / If-Then
                </span>
              </div>
            </div>
            <ScriptSectionAccordion
              sections={activeType.sections}
              fillValues={fillValues}
              doneIds={doneIds}
              openId={openId}
              onOpenChange={(id) =>
                // Compares against `openId` (the resolved, possibly
                // default-to-first-section value), not the raw
                // `openIdByType` entry — that entry is unset the first time
                // a type's default section is showing, which made the
                // first click on it "confirm" it open instead of closing it.
                setOpenIdByType((prev) => ({
                  ...prev,
                  [activeType.id]: openId === id ? null : id,
                }))
              }
              onMarkDone={(section) => {
                setDoneIds((prev) => new Set(prev).add(section.id));
                const idx = activeType.sections.findIndex((s) => s.id === section.id);
                const next = activeType.sections[idx + 1];
                if (next) {
                  setOpenIdByType((prev) => ({ ...prev, [activeType.id]: next.id }));
                }
              }}
              onShowObjections={(key) => setObjectionsModalKey(key)}
              editMode={editMode}
              onEditBlock={handleEditBlock}
              onEditSectionTitle={handleEditSectionTitle}
            />
          </>
        )
      )}

      <ObjectionsModal
        category={objectionsModalKey ? (data.objections[objectionsModalKey] ?? null) : null}
        onClose={() => setObjectionsModalKey(null)}
      />

      {editMode && dirtyCount > 0 && (
        <div className="sticky bottom-4 flex items-center justify-between rounded-xl border-[1.5px] border-copper-dim-gradient bg-surface p-4 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)]">
          <p className="text-sm text-foreground">
            {dirtyCount} unsaved {dirtyCount === 1 ? "change" : "changes"}
          </p>
          <Button onClick={() => setShowReview(true)}>Review Changes</Button>
        </div>
      )}

      <ScriptReviewModal
        open={showReview}
        onClose={() => setShowReview(false)}
        diff={diffForReview}
        saving={saving}
        saveError={saveError}
        onPublish={handlePublish}
      />
      </div>

      {setupOpen && (
        <ScriptSetupDrawer
          onClose={() => setSetupOpen(false)}
          onContinue={(values) => {
            setFieldValues(values);
            setSetupOpen(false);
          }}
        />
      )}
    </div>
  );
}
