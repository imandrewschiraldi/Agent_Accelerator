/** Shapes returned by GET /api/agent/scripts — DB rows, not the
 * lib/scripts/types.ts seed-data union (those are for the initial content
 * definitions; these are what actually renders, live-edited or not). */

export type ApiScriptBlock = {
  id: string;
  order: number;
  kind: string;
  html: string | null;
  text: string | null;
  heading: string | null;
  label: string | null;
  items: unknown;
};

export type ApiScriptSection = {
  id: string;
  title: string;
  order: number;
  objectionsKey: string | null;
  blocks: ApiScriptBlock[];
};

export type ApiScriptType = {
  id: string;
  key: string;
  label: string;
  heading: string;
  mindset: string;
  order: number;
  sections: ApiScriptSection[];
};

export type ApiObjectionCategory = {
  id: string;
  title: string;
  sub: string;
  items: { q: string; a: string }[];
};

export type ScriptsApiResponse = {
  scriptTypes: ApiScriptType[];
  objections: Record<string, ApiObjectionCategory>;
};

export type ChecklistItem = { text: string; filler?: string };

export type LeadForScript = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  state: string;
  beneficiary: string | null;
  beneficiaryRelationship: string | null;
} | null;
