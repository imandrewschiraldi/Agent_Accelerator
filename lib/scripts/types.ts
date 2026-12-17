/** Content model for the native Guided Scripts page (components/agent/scripts/).
 * Ported from the standalone public/tools/sales-script.html tool, which this
 * replaces. Block `kind`s mirror that tool's color-coded legend exactly
 * (client dialogue / agent-only note / if-then condition / power question /
 * sub-label / bulleted callout / discovery checklist) so the redesign changes
 * presentation only, never the underlying script content or structure.
 *
 * Any of the client/agent placeholder variants the original script text used
 * ("(Client's Name)", "[Agent Name]", etc.) are left exactly as written in
 * these blocks' `html` — substitution happens at render time, in
 * interpolate.ts, so porting content here never has to also rewrite it into
 * a token syntax by hand. */

export type ScriptBlock =
  | { kind: "client"; html: string }
  | { kind: "agentNote"; html: string }
  | { kind: "condition"; html: string }
  | { kind: "gold"; html: string }
  | { kind: "subLabel"; text: string }
  | { kind: "bulletNote"; heading: string; items: string[] }
  | {
      kind: "checklist";
      label: string;
      items: { text: string; filler?: string }[];
    }
  | {
      // The original tool's "subdrop" — a collapsed-by-default alternate
      // path nested inside a section (e.g. Mortgage Protection's "Need to
      // book an appointment instead?"), independent of the section's own
      // open/closed state and Mark Done. `blocks` holds plain prose blocks
      // only (client/agentNote/condition/gold/subLabel) — never another
      // subDropdown or a checklist, which the source tool never nests here.
      kind: "subDropdown";
      title: string;
      blocks: Exclude<ScriptBlock, { kind: "subDropdown" } | { kind: "checklist" }>[];
    };

export type ScriptSection = {
  /** Matches the original tool's section id (e.g. "iu3") purely for
   * traceability back to the source file — not used for routing. */
  id: string;
  title: string;
  blocks: ScriptBlock[];
  /** Key into OBJECTIONS (lib/scripts/content/objections.ts) for this
   * section's "Objections" button, when it has one — the IUL and FIA
   * closing sections, among others, don't. */
  objectionsKey?: string;
};

export type ScriptType = {
  id: string;
  /** Selector button label, e.g. "Mortgage Protection". */
  label: string;
  /** Page heading, e.g. "IUL / Cash Value Life Script". */
  heading: string;
  mindset: string;
  sections: ScriptSection[];
};

export type ObjectionItem = { q: string; a: string };

export type ObjectionCategory = {
  title: string;
  sub: string;
  items: ObjectionItem[];
};
