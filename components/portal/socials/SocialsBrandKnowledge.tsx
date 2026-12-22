"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { BookOpen, Check, Loader2, Plus, ShieldCheck, X } from "lucide-react";

type BrandProfile = {
  tone: string;
  goToPhrases: string[];
  avoidPhrases: string[];
  complianceNotes: string;
};

const EMPTY: BrandProfile = { tone: "", goToPhrases: [], avoidPhrases: [], complianceNotes: "" };

const FIELD_STYLE: CSSProperties = {
  width: "100%",
  minHeight: 90,
  background: "var(--sm-surface-hi)",
  border: "1px solid var(--sm-border)",
  borderRadius: 14,
  padding: 14,
  color: "var(--sm-text)",
  fontFamily: "var(--sm-font-body)",
  fontSize: 13.5,
  resize: "vertical",
};

function PhraseList({
  label,
  phrases,
  onAdd,
  onRemove,
  removeColor,
}: {
  label: string;
  phrases: string[];
  onAdd: (phrase: string) => void;
  onRemove: (index: number) => void;
  removeColor?: string;
}) {
  const [draft, setDraft] = useState("");

  function submit() {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setDraft("");
  }

  return (
    <div>
      <div style={{ fontSize: 12, color: "var(--sm-text-faint)", marginBottom: 6 }}>{label}</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {phrases.length === 0 && <span style={{ fontSize: 12.5, color: "var(--sm-text-faint)" }}>None saved yet.</span>}
        {phrases.map((phrase, i) => (
          <span
            key={`${phrase}-${i}`}
            className="pill"
            style={{ display: "inline-flex", alignItems: "center", gap: 6, ...(removeColor ? { color: removeColor, borderColor: `${removeColor}66` } : {}) }}
          >
            {phrase}
            <button
              type="button"
              onClick={() => onRemove(i)}
              aria-label={`Remove ${phrase}`}
              style={{ display: "flex", background: "none", border: "none", padding: 0, cursor: "pointer", color: "inherit", opacity: 0.7 }}
            >
              <X width={11} height={11} />
            </button>
          </span>
        ))}
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Add a phrase..."
          className="field-sm"
          style={{ flex: 1, fontSize: 13 }}
        />
        <button type="button" className="btn btn-ghost btn-sm" onClick={submit} disabled={!draft.trim()}>
          <Plus width={13} height={13} />
          Add
        </button>
      </div>
    </div>
  );
}

/** Real, persisted brand voice/compliance profile — saved to
 * SocialBrandProfile via /api/socials/brand-knowledge, and read by
 * generateCaption (lib/socials/captions.ts) to steer every AI-generated
 * caption, not just displayed here. */
export function SocialsBrandKnowledge() {
  const [profile, setProfile] = useState<BrandProfile>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/socials/brand-knowledge")
      .then((res) => res.json())
      .then((data) => setProfile({ tone: data.tone ?? "", goToPhrases: data.goToPhrases ?? [], avoidPhrases: data.avoidPhrases ?? [], complianceNotes: data.complianceNotes ?? "" }))
      .finally(() => setLoading(false));
  }, []);

  async function save(next: BrandProfile) {
    setProfile(next);
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch("/api/socials/brand-knowledge", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (res.ok) {
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      }
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 40 }}>
        <Loader2 width={18} height={18} className="animate-spin" style={{ color: "var(--sm-text-faint)" }} />
      </div>
    );
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BookOpen width={16} height={16} style={{ color: "var(--sm-copper-hi)" }} />
            Voice &amp; tone
          </h2>
          {saving && <Loader2 width={14} height={14} className="animate-spin" style={{ color: "var(--sm-text-faint)" }} />}
          {!saving && saved && (
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--sm-green)" }}>
              <Check width={13} height={13} /> Saved
            </span>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div style={{ fontSize: 12, color: "var(--sm-text-faint)", marginBottom: 4 }}>Tone</div>
            <textarea
              value={profile.tone}
              onChange={(e) => setProfile({ ...profile, tone: e.target.value })}
              onBlur={() => save(profile)}
              placeholder="e.g. Direct, conversational, and a little blunt — more &quot;talking to a friend who needs to hear it&quot; than corporate insurance copy."
              rows={3}
              style={FIELD_STYLE}
            />
          </div>
          <div className="hr" style={{ margin: 0 }} />
          <PhraseList
            label="Go-to phrases"
            phrases={profile.goToPhrases}
            onAdd={(phrase) => save({ ...profile, goToPhrases: [...profile.goToPhrases, phrase] })}
            onRemove={(i) => save({ ...profile, goToPhrases: profile.goToPhrases.filter((_, idx) => idx !== i) })}
          />
          <div className="hr" style={{ margin: 0 }} />
          <PhraseList
            label="Avoid"
            phrases={profile.avoidPhrases}
            onAdd={(phrase) => save({ ...profile, avoidPhrases: [...profile.avoidPhrases, phrase] })}
            onRemove={(i) => save({ ...profile, avoidPhrases: profile.avoidPhrases.filter((_, idx) => idx !== i) })}
            removeColor="#f5a3a3"
          />
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2 className="h2" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck width={16} height={16} style={{ color: "var(--sm-green)" }} />
            Compliance guardrails
          </h2>
        </div>
        <p style={{ fontSize: 13.5, color: "var(--sm-text-dim)", margin: "0 0 12px" }}>
          Every AI-generated caption is checked against these notes before it&apos;s suggested — e.g. disclaimers that depend on
          underwriting, no implying guaranteed approval, or state-specific disclosures.
        </p>
        <textarea
          value={profile.complianceNotes}
          onChange={(e) => setProfile({ ...profile, complianceNotes: e.target.value })}
          onBlur={() => save(profile)}
          placeholder="e.g. No stated premium or coverage amount without a disclaimer that it depends on underwriting."
          rows={4}
          style={FIELD_STYLE}
        />
      </div>
    </div>
  );
}
