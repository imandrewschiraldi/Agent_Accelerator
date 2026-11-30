"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Input";
import { AgentLeadImportForm } from "@/components/agent/AgentLeadImportForm";
import { cn } from "@/lib/cn";
import { LeadStatus } from "@/lib/leadStatus";
import { LeadType } from "@/lib/leadType";
import { resolveLeadTypeLabel } from "@/lib/agencyOptions";
import { formatPhone, telHref } from "@/lib/formatPhone";
import { formatDob } from "@/lib/formatDob";

type PipelineStage = { id: string; name: string; systemKey: string | null };

type Lead = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  state: string;
  dateOfBirth: string | null;
  status: LeadStatus;
  leadType: LeadType;
  leadTypeOption: { label: string } | null;
  pipelineStage: PipelineStage | null;
};

const LEAD_TYPE_SHORT_LABELS: Record<LeadType, string> = {
  VETERANS_FINAL_EXPENSE: "VFE",
  MORTGAGE_PROTECTION: "MP",
  FINAL_EXPENSE: "FE",
  IUL: "IUL",
  ANNUITY: "ANN",
  WHOLE_LIFE: "WL",
  TERM_LIFE: "TL",
};

function buildFilterParams(stageId: string | "ALL", archiveView: boolean, state: string) {
  const params = new URLSearchParams();
  if (archiveView) {
    params.set("archived", "true");
  } else if (stageId !== "ALL") {
    params.set("pipelineStageId", stageId);
  }
  if (state) {
    params.set("state", state);
  }
  return params;
}

export function AgentLeadList({ initialLeads }: { initialLeads: Lead[] }) {
  // The admin's own Lead-phase pipeline — same dynamic list Book of
  // Business already filters/moves by (see lib/pipelineStages.ts's
  // seeded defaults plus whatever custom stages an admin has added), so a
  // stage added or renamed there shows up here too without a code change.
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [tab, setTab] = useState<string>("ALL");
  const [archiveView, setArchiveView] = useState(false);
  const [stateFilter, setStateFilter] = useState("");
  const [stateOptions, setStateOptions] = useState<{ state: string; count: number }[]>([]);
  const [leads, setLeads] = useState<Lead[]>(initialLeads);
  const [loading, setLoading] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const filterParams = buildFilterParams(tab, archiveView, stateFilter);
  const filterQuery = filterParams.toString();

  // Sold leads keep their own Archive toggle below rather than a tab here —
  // same "Active" scope the old fixed 6-status tab row covered.
  const activeTabs = stages.filter((s) => s.systemKey !== "SOLD");

  useEffect(() => {
    async function loadStates() {
      const res = await fetch("/api/agent/leads/states");
      if (res.ok) {
        const data = await res.json();
        setStateOptions(data.states);
      }
    }

    async function loadStages() {
      const res = await fetch("/api/portal/pipeline-stages?phase=LEAD");
      if (res.ok) {
        const data = await res.json();
        setStages(data.stages);
      }
    }

    loadStates();
    loadStages();
  }, []);

  useEffect(() => {
    async function loadLeads() {
      setLoading(true);
      try {
        const res = await fetch(`/api/agent/leads?${filterQuery}`);
        const data = await res.json();
        setLeads(data.leads);
      } finally {
        setLoading(false);
      }
    }

    loadLeads();
  }, [filterQuery, reloadKey]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-end">
        <Button onClick={() => setShowImport((s) => !s)}>{showImport ? "Cancel" : "Import Leads"}</Button>
      </div>

      {showImport && (
        <AgentLeadImportForm
          onImported={() => {
            setShowImport(false);
            setReloadKey((k) => k + 1);
          }}
        />
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setArchiveView(false);
              setTab("ALL");
            }}
            className={cn(
              "font-condensed rounded-lg border-[1.5px] px-4 py-2 text-[13px] font-bold tracking-[0.05em] uppercase transition-colors",
              !archiveView && tab === "ALL"
                ? "toggle-pill-active"
                : "border-copper-hover-gradient text-muted hover:text-foreground",
            )}
          >
            All Active
          </button>
          {activeTabs.map((s) => (
            <button
              key={s.id}
              onClick={() => {
                setArchiveView(false);
                setTab(s.id);
              }}
              className={cn(
                "font-condensed rounded-lg border-[1.5px] px-4 py-2 text-[13px] font-bold tracking-[0.05em] uppercase transition-colors",
                !archiveView && tab === s.id
                  ? "toggle-pill-active"
                  : "border-copper-hover-gradient text-muted hover:text-foreground",
              )}
            >
              {s.name}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="w-40"
          >
            <option value="">All States</option>
            {stateOptions.map((s) => (
              <option key={s.state} value={s.state}>
                {s.state} ({s.count.toLocaleString()})
              </option>
            ))}
          </Select>
          <a href={`/api/agent/leads/export?${filterQuery}`}>
            <Button variant="secondary">Export CSV</Button>
          </a>
          <button
            onClick={() => setArchiveView(true)}
            className={cn(
              "font-condensed rounded-lg border-[1.5px] px-4 py-2 text-[13px] font-bold tracking-[0.05em] uppercase transition-colors",
              archiveView ? "toggle-pill-active" : "border-border text-muted hover:border-copper-gradient hover:text-foreground",
            )}
          >
            Archive
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-[10px] border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">State</th>
              <th className="px-4 py-3">DOB</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {!loading && leads.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-muted">
                  No leads here.
                </td>
              </tr>
            )}
            {leads.map((lead) => (
              <tr key={lead.id} className="border-b border-border/60 hover:bg-surface2">
                <td className="px-4 py-3">
                  <Link href={`/agent/leads/${lead.id}?${filterQuery}`} className="text-white hover:metal-copper-text">
                    {lead.firstName} {lead.lastName}
                  </Link>
                </td>
                <td className="px-4 py-3 text-muted">
                  <a href={telHref(lead.phone)} className="hover:metal-copper-text hover:underline">
                    {formatPhone(lead.phone)}
                  </a>
                </td>
                <td className="px-4 py-3 text-muted">{lead.state}</td>
                <td className="px-4 py-3 text-muted">{formatDob(lead.dateOfBirth)}</td>
                <td className="px-4 py-3 text-muted" title={resolveLeadTypeLabel(lead) ?? ""}>
                  {lead.leadTypeOption ? lead.leadTypeOption.label : LEAD_TYPE_SHORT_LABELS[lead.leadType]}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={lead.status} pipelineStage={lead.pipelineStage} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
