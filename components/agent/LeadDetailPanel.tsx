"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { format } from "date-fns";
import { Phone as PhoneIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { Modal } from "@/components/ui/Modal";
import { ClientSuitabilitySheet, type SuitabilityLead } from "./ClientSuitabilitySheet";
import { LEAD_DETAILS_FIELDS } from "./LeadDetailsSection";
import { ActivityTimeline } from "@/components/portal/ActivityTimeline";
import { LeadTasksPanel } from "@/components/portal/LeadTasksPanel";
import { CustomFieldsSection } from "@/components/portal/CustomFieldsSection";
import { TagCombobox } from "@/components/agent/contacts/TagCombobox";
import { OptionSelect, type AgencyOptionRow } from "@/components/agent/contacts/OptionSelect";
import { LEAD_STATUS_LABELS, LeadStatus } from "@/lib/leadStatus";
import { isLeadType, LeadType } from "@/lib/leadType";
import { resolveLeadTypeLabel } from "@/lib/agencyOptions";
import { cn } from "@/lib/cn";
import { formatPhone, telHref } from "@/lib/formatPhone";
import { formatDob } from "@/lib/formatDob";

function PhoneLink({ phone }: { phone: string }) {
  return (
    <a
      href={telHref(phone)}
      className="inline-flex items-center gap-1 font-semibold metal-copper-text transition-colors hover:metal-copper-dim-text hover:underline"
    >
      <PhoneIcon className="h-3.5 w-3.5 shrink-0" />
      {formatPhone(phone)}
    </a>
  );
}

type PipelineStage = {
  id: string;
  name: string;
  systemKey: string | null;
  isLostStage: boolean;
};

type Note = {
  id: string;
  body: string;
  createdAt: string;
  author: { name: string } | null;
};

type ContactLogEntry = {
  id: string;
  status: LeadStatus;
  createdAt: string;
  agent: { name: string } | null;
};

// Lead is SuitabilityLead (every Client Suitability Sheet field) plus the
// rest of what this page itself needs — the header, status buttons,
// Contact Log, and Notes sections.
type Lead = SuitabilityLead & {
  id: string;
  leadNumber: string | null;
  firstName: string;
  lastName: string;
  phone: string;
  state: string;
  dateOfBirth: string | null;
  status: LeadStatus;
  pipelineStage: PipelineStage | null;
  leadType: LeadType;
  leadTypeOption: { id: string; label: string; key: string } | null;
  source: string | null;
  tags: string[];
  isArchived: boolean;
  isVaulted: boolean;
  createdAt: string;
  notes: Note[];
  contactLogEntries: ContactLogEntry[];
  email?: string | null;
  city?: string | null;
  zip?: string | null;
  county?: string | null;
  country?: string | null;
  employer?: string | null;
  gender?: string | null;
  maritalStatus?: string | null;
  militaryBranch?: string | null;
  vendorNotes?: string | null;
};

// The quick-edit form's shape — name/phone/state/dob plus every Lead
// Details field, all under the one Save Changes button. Built from a
// function (not inlined at each call site) since it's needed both to seed
// useState's initial value and to reset the form when "Edit" is pressed
// again after a Prev/Next navigation swapped `lead` out from under it.
function buildEditForm(lead: Lead) {
  const form: Record<string, string> = {
    firstName: lead.firstName,
    lastName: lead.lastName,
    phone: lead.phone,
    state: lead.state,
    dateOfBirth: lead.dateOfBirth?.slice(0, 10) ?? "",
  };
  for (const f of LEAD_DETAILS_FIELDS) {
    form[f.key] = (lead[f.key] as string | null | undefined) ?? "";
  }
  form.vendorNotes = lead.vendorNotes ?? "";
  return form;
}

type Navigation = {
  prevId: string | null;
  nextId: string | null;
  position: number | null;
  total: number;
  filterQuery: string;
};

export function LeadDetailPanel({
  lead: initialLead,
  navigation,
  basePath = "/agent/leads",
  backHref = "/agent/dashboard",
  backLabel = "Back to My Leads",
  canEdit = false,
  canDelete = false,
}: {
  lead: Lead;
  navigation: Navigation;
  basePath?: string;
  backHref?: string;
  backLabel?: string;
  // Editing/deleting a lead's own details (not just its status) is a
  // My Leads-only concept — the shared Vault view never passes these, so
  // that flow is completely unaffected by default.
  canEdit?: boolean;
  canDelete?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Set on the Prev/Next hrefs below and read back after navigating, so the
  // newly-mounted card knows which way it should slide in from. Absent on
  // a fresh/direct visit (from the lead list, a bookmark, etc.), where no
  // slide direction makes sense.
  const navDirection = searchParams.get("dir");
  const [lead, setLead] = useState(initialLead);
  // Bumped after any action that adds a new Activity Timeline entry
  // (stage move, note) — leadId itself never changes on this page, so
  // without this the timeline would only ever show what existed on load.
  const [activityKey, setActivityKey] = useState(0);
  const [lostReasonStageId, setLostReasonStageId] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The admin's own Lead-phase pipeline — same dynamic list Book of
  // Business and My Leads already move leads through, so a custom stage
  // shows up as a pickable option here too.
  const [stages, setStages] = useState<PipelineStage[]>([]);

  useEffect(() => {
    fetch("/api/portal/pipeline-stages?phase=LEAD")
      .then((res) => res.json())
      .then((data) => setStages(data.stages))
      .catch(() => {});
  }, []);

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState(() => buildEditForm(lead));
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function navHref(id: string, dir: "prev" | "next") {
    const params = new URLSearchParams(navigation.filterQuery);
    params.set("dir", dir);
    return `${basePath}/${id}?${params.toString()}`;
  }
  const prevHref = navigation.prevId
    ? navHref(navigation.prevId, "prev")
    : null;
  const nextHref = navigation.nextId
    ? navHref(navigation.nextId, "next")
    : null;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const isEditing =
        target.tagName === "INPUT" || target.tagName === "TEXTAREA";
      if (isEditing) return;

      if (e.key === "ArrowLeft" && prevHref) {
        router.push(prevHref);
      } else if (e.key === "ArrowRight" && nextHref) {
        router.push(nextHref);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [prevHref, nextHref, router]);

  async function moveStage(stageId: string, reason?: string) {
    const target = stages.find((s) => s.id === stageId);
    if (target?.isLostStage && reason === undefined) {
      setLostReasonStageId(stageId);
      return;
    }
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/agent/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pipelineStageId: stageId, lostReason: reason }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error ?? "Failed to update status");
      return;
    }
    setLead((prev) => ({
      ...prev,
      status: data.lead.status,
      pipelineStage: data.lead.pipelineStage,
      isArchived: data.lead.isArchived,
      isVaulted: data.lead.isVaulted,
      contactLogEntries: data.lead.contactLogEntries,
    }));
    setActivityKey((k) => k + 1);
    setLostReasonStageId(null);
    setLostReason("");
    router.refresh();
  }

  function startEditing() {
    setEditForm(buildEditForm(lead));
    setEditError(null);
    setEditing(true);
  }

  async function saveEdit() {
    setEditSaving(true);
    setEditError(null);
    const res = await fetch(`/api/agent/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editForm),
    });
    const data = await res.json();
    setEditSaving(false);
    if (!res.ok) {
      setEditError(data.error ?? "Failed to save changes");
      return;
    }
    setLead((prev) => ({ ...prev, ...data.lead }));
    setEditing(false);
    router.refresh();
  }

  // Lead Type / Source / Tags — always-editable, independent of the
  // name/phone/state/dob quick-edit form above (that one toggles via
  // `editing`; these three never were hidden behind it on the Contacts
  // page's ContactDrawer either, so they shouldn't be here). Mirrors
  // ContactDrawer's own identically-named handlers.
  async function updateLeadType(option: AgencyOptionRow | null) {
    if (!option) return;
    const payload = isLeadType(option.key)
      ? { leadType: option.key }
      : { leadTypeOptionId: option.id };
    setLead((prev) => ({
      ...prev,
      leadType: isLeadType(option.key) ? option.key : prev.leadType,
      leadTypeOption: isLeadType(option.key) ? null : option,
    }));
    await fetch(`/api/agent/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }

  async function updateSource(option: AgencyOptionRow | null) {
    setLead((prev) => ({ ...prev, source: option?.label ?? null }));
    await fetch(`/api/agent/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: option?.label ?? null }),
    });
  }

  async function addTag(tag: string) {
    if (!tag.trim()) return;
    const next = Array.from(new Set([...lead.tags, tag.trim()]));
    setLead((prev) => ({ ...prev, tags: next }));
    await fetch(`/api/agent/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: next }),
    });
  }

  async function removeTag(tag: string) {
    const next = lead.tags.filter((t) => t !== tag);
    setLead((prev) => ({ ...prev, tags: next }));
    await fetch(`/api/agent/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tags: next }),
    });
  }

  async function deleteLead() {
    if (
      !window.confirm(
        `Permanently delete ${lead.firstName} ${lead.lastName}? This can't be undone.`,
      )
    )
      return;
    setDeleting(true);
    setDeleteError(null);
    const res = await fetch(`/api/agent/leads/${lead.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      router.push(backHref);
      router.refresh();
      return;
    }
    const data = await res.json().catch(() => null);
    setDeleteError(data?.error ?? "Failed to delete lead");
    setDeleting(false);
  }

  async function addNote() {
    if (!noteBody.trim()) return;
    setSaving(true);
    const res = await fetch(`/api/agent/leads/${lead.id}/notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: noteBody }),
    });
    setSaving(false);
    if (res.ok) {
      const data = await res.json();
      setLead((prev) => ({ ...prev, notes: [data.note, ...prev.notes] }));
      setNoteBody("");
      setActivityKey((k) => k + 1);
    }
  }

  const headerActions = (
    <>
      {(canEdit || canDelete) && !lead.isArchived && (
        <div className="flex gap-2">
          {canEdit && (
            <Button variant="ghost" onClick={startEditing}>
              Edit
            </Button>
          )}
          {canDelete && (
            <Button
              variant="ghost"
              onClick={deleteLead}
              disabled={deleting}
              className="!text-red-light"
            >
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          )}
        </div>
      )}
      <StatusBadge status={lead.status} />
    </>
  );

  return (
    // lg:pt-24 (not just pt-10) because the desktop top bar's Ask A.T.L.A.S.
    // pill and icon cluster are position:absolute over this page's top 74px
    // (see Sidebar.tsx's HEADER_HEIGHT) — this page has no PageHeading
    // wordmark reserving that band, so without this clearance the nav row's
    // own Prev/Next buttons render underneath and become unclickable. Same
    // fix as app/(portal)/profile/page.tsx.
    <div className="space-y-6 pt-10 lg:pt-24">
      <div className="flex items-center justify-between">
        <Link
          href={backHref}
          className="text-sm text-muted hover:text-foreground"
        >
          &larr; {backLabel}
        </Link>
        <div className="flex items-center gap-3">
          {navigation.position && (
            <span className="font-condensed metal-copper-text text-xs font-bold tracking-[0.1em] uppercase">
              Lead {navigation.position} of {navigation.total}
            </span>
          )}
          <div className="flex gap-2">
            <Button
              variant="ghost"
              className="metal-copper-text"
              disabled={!prevHref}
              onClick={() => prevHref && router.push(prevHref)}
            >
              &larr; Prev
            </Button>
            <Button
              variant="ghost"
              className="metal-copper-text"
              disabled={!nextHref}
              onClick={() => nextHref && router.push(nextHref)}
            >
              Next &rarr;
            </Button>
          </div>
        </div>
      </div>

      <Card
        key={lead.id}
        className={cn(
          "relative overflow-hidden",
          navDirection === "next" && "animate-lead-card-next",
          navDirection === "prev" && "animate-lead-card-prev",
        )}
      >
        {editing ? (
          <CardHeader>
            <CardTitle>Edit Lead</CardTitle>
          </CardHeader>
        ) : (
          <>
            <CardHeader>
              <div>
                <CardTitle>
                  {lead.firstName} {lead.lastName}
                </CardTitle>
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
                  <PhoneLink phone={lead.phone} />
                  <span>
                    &middot; {lead.state} &middot; DOB{" "}
                    {formatDob(lead.dateOfBirth)} &middot;{" "}
                    {resolveLeadTypeLabel(lead)}
                  </span>
                </p>
                <p className="mt-1 font-mono text-xs text-muted">
                  {lead.leadNumber ?? "—"} &middot; Added{" "}
                  {format(new Date(lead.createdAt), "MMM d, yyyy")}
                </p>
              </div>
              <div className="flex items-center gap-3">{headerActions}</div>
            </CardHeader>
          </>
        )}

        {editing && (
          <div className="mb-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input
                placeholder="First Name"
                value={editForm.firstName}
                onChange={(e) =>
                  setEditForm({ ...editForm, firstName: e.target.value })
                }
              />
              <Input
                placeholder="Last Name"
                value={editForm.lastName}
                onChange={(e) =>
                  setEditForm({ ...editForm, lastName: e.target.value })
                }
              />
              <Input
                placeholder="Phone"
                value={editForm.phone}
                onChange={(e) =>
                  setEditForm({ ...editForm, phone: e.target.value })
                }
              />
              <Input
                placeholder="State"
                value={editForm.state}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    state: e.target.value.toUpperCase(),
                  })
                }
                maxLength={2}
              />
              <Input
                type="date"
                placeholder="Date of Birth (optional)"
                value={editForm.dateOfBirth}
                onChange={(e) =>
                  setEditForm({ ...editForm, dateOfBirth: e.target.value })
                }
              />
            </div>

            <div>
              <p className="font-condensed mb-1.5 text-[11px] font-extrabold tracking-[0.12em] text-copper uppercase">
                Lead Details
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {LEAD_DETAILS_FIELDS.map((f) => (
                  <div key={f.key}>
                    <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                      {f.label}
                    </label>
                    <Input
                      placeholder={f.placeholder}
                      value={editForm[f.key] ?? ""}
                      onChange={(e) => setEditForm({ ...editForm, [f.key]: e.target.value })}
                    />
                  </div>
                ))}
                <div className="sm:col-span-3">
                  <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                    Source Notes
                  </label>
                  <textarea
                    value={editForm.vendorNotes ?? ""}
                    rows={2}
                    onChange={(e) => setEditForm({ ...editForm, vendorNotes: e.target.value })}
                    className="w-full resize-none rounded-lg border-copper-focus-gradient bg-surface2 px-3 py-2.5 text-sm text-foreground placeholder:text-muted focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {editError && <p className="text-sm text-red-light">{editError}</p>}
            <div className="flex gap-2">
              <Button onClick={saveEdit} disabled={editSaving}>
                {editSaving ? "Saving..." : "Save Changes"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setEditing(false)}
                disabled={editSaving}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
        {deleteError && (
          <p className="mb-4 text-sm text-red-light">{deleteError}</p>
        )}

        {canEdit && !lead.isArchived && (
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div>
              <label className="font-condensed mb-1.5 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                Lead Type
              </label>
              <OptionSelect
                kind="LEAD_TYPE"
                value={
                  lead.leadTypeOption ?? {
                    id: "",
                    label: resolveLeadTypeLabel(lead) ?? lead.leadType,
                    key: lead.leadType,
                  }
                }
                onChange={updateLeadType}
              />
            </div>
            <div>
              <label className="font-condensed mb-1.5 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                Source
              </label>
              <OptionSelect
                kind="LEAD_SOURCE"
                value={lead.source ? { id: "", label: lead.source, key: lead.source } : null}
                onChange={updateSource}
                placeholder="Select source…"
              />
            </div>
            <div className="col-span-2">
              <label className="font-condensed mb-1.5 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                Tags
              </label>
              <TagCombobox tags={lead.tags} onAdd={addTag} onRemove={removeTag} />
            </div>
          </div>
        )}

        {!editing &&
          canEdit &&
          !lead.isArchived &&
          (() => {
            const populated = LEAD_DETAILS_FIELDS.filter((f) => lead[f.key]);
            if (populated.length === 0 && !lead.vendorNotes) return null;
            return (
              <div className="mb-4">
                <p className="font-condensed mb-1.5 text-[11px] font-extrabold tracking-[0.12em] text-copper uppercase">
                  Lead Details
                </p>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                  {populated.map((f) => (
                    <div key={f.key}>
                      <dt className="font-condensed text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                        {f.label}
                      </dt>
                      <dd className="text-white">{String(lead[f.key])}</dd>
                    </div>
                  ))}
                  {lead.vendorNotes && (
                    <div className="col-span-2 sm:col-span-3">
                      <dt className="font-condensed text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                        Source Notes
                      </dt>
                      <dd className="text-white">{lead.vendorNotes}</dd>
                    </div>
                  )}
                </dl>
              </div>
            );
          })()}

        {!editing &&
          (lead.isArchived ? (
            <p className="rounded-[10px] border border-border bg-surface2 p-3 text-sm text-muted">
              This lead is{" "}
              {(lead.pipelineStage?.name ?? LEAD_STATUS_LABELS[lead.status]).toLowerCase()}{" "}
              and locked — it has exited your active pool.
            </p>
          ) : (
            <div>
              <label className="font-condensed mb-2 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
                Update Status
              </label>
              <div className="flex flex-wrap gap-2">
                {stages.map((stage) => {
                  // A not-yet-migrated lead has no pipelineStageId yet —
                  // fall back to matching the stage whose systemKey equals
                  // its legacy status, same dual-match the PATCH route and
                  // list filters already use.
                  const isActive = lead.pipelineStage
                    ? stage.id === lead.pipelineStage.id
                    : stage.systemKey === lead.status;
                  return (
                    <Button
                      key={stage.id}
                      // Flat/muted treatment for both My Leads and Vault —
                      // the shiny metal-copper buttons are gone everywhere.
                      variant="ghost"
                      disabled={saving}
                      onClick={() => moveStage(stage.id)}
                      className={cn(isActive && "toggle-pill-active")}
                    >
                      {stage.name}
                    </Button>
                  );
                })}
              </div>
            </div>
          ))}
        {!editing && error && (
          <p className="mt-3 text-sm text-red-light">{error}</p>
        )}
      </Card>

      {canEdit && !lead.isArchived && (
        <ClientSuitabilitySheet
          key={`suitability-${lead.id}`}
          lead={lead}
          onUpdate={(patch) => setLead((prev) => ({ ...prev, ...patch }))}
        />
      )}

      <CustomFieldsSection leadId={lead.id} />

      <LeadTasksPanel leadId={lead.id} />

      <ActivityTimeline leadId={lead.id} refreshKey={activityKey} />

      <Card>
        <CardHeader>
          <CardTitle>Contact Log</CardTitle>
        </CardHeader>
        <p className="mb-3 text-sm text-muted">
          A record of every time this lead was marked Contacted, No Answer, or
          Not Interested — so you can see who&apos;s already reached out before
          calling.
        </p>
        <div className="space-y-2">
          {lead.contactLogEntries.length === 0 && (
            <p className="text-sm text-muted">
              No contact attempts logged yet.
            </p>
          )}
          {lead.contactLogEntries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between rounded-lg border border-border bg-surface2 px-3 py-2 text-sm"
            >
              <span className="font-semibold text-white">
                {LEAD_STATUS_LABELS[entry.status]}
              </span>
              <span className="text-xs text-muted">
                {entry.agent?.name ?? "Former Agent"} &middot;{" "}
                {format(new Date(entry.createdAt), "MMM d, yyyy h:mm a")}
              </span>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notes</CardTitle>
        </CardHeader>
        <div className="mb-4 flex gap-2">
          <textarea
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder="Add a note about this lead..."
            className="min-h-20 w-full rounded-lg border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
          />
          <Button onClick={addNote} disabled={saving || !noteBody.trim()}>
            Add
          </Button>
        </div>
        <div className="space-y-3">
          {lead.notes.length === 0 && (
            <p className="text-sm text-muted">No notes yet.</p>
          )}
          {lead.notes.map((note) => (
            <Callout key={note.id} variant="teal">
              <p className="text-white">{note.body}</p>
              <p className="mt-1 text-xs text-teal-light">
                {note.author?.name ?? "Former Agent"} &middot;{" "}
                {format(new Date(note.createdAt), "MMM d, yyyy h:mm a")}
              </p>
            </Callout>
          ))}
        </div>
      </Card>

      <p className="text-center text-xs text-muted">
        Tip: use the &larr; and &rarr; arrow keys to move between leads.
      </p>

      {lostReasonStageId && (
        <Modal
          open
          onClose={() => {
            setLostReasonStageId(null);
            setLostReason("");
          }}
          title="Why was this lost?"
          maxWidthClassName="max-w-md"
        >
          <div className="space-y-3">
            <p className="text-sm text-muted">Optional, but helps spot patterns later.</p>
            <textarea
              autoFocus
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="e.g. Went with a competitor, price too high, unresponsive..."
              rows={3}
              className="w-full rounded-lg border border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
            />
            <div className="flex gap-2">
              <Button
                onClick={() => moveStage(lostReasonStageId, lostReason)}
                disabled={saving}
                className="flex-1"
              >
                {saving ? "Saving..." : "Update Status"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setLostReasonStageId(null);
                  setLostReason("");
                }}
                disabled={saving}
              >
                Cancel
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
