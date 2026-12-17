/** Fills the client/agent placeholders in ported script text with the live
 * values from the guided script's setup screen. The original script writers
 * used several different bracket styles for the same idea over time
 * ("(Client's Name)", "[Client Name]", "(client first name)", "(Agent)",
 * "[Agent Name]", "[Agent Number]", "(Client's Full Name)",
 * "(client's state)") — rather than hunting down and rewriting every one by
 * hand when porting content, this matches all of them by pattern and swaps
 * in whichever value is available. A placeholder is left exactly as written
 * when its value is missing, so it still reads as an obvious cue to say the
 * client's name/number out loud instead of silently vanishing. */

export type ScriptFillValues = {
  clientFirstName?: string;
  clientFullName?: string;
  clientState?: string;
  beneficiaryName?: string;
  agentName?: string;
  agentPhone?: string;
};

const REPLACERS: { pattern: RegExp; value: (v: ScriptFillValues) => string | undefined }[] = [
  {
    pattern: /[([]client'?s?\s*full\s*name[)\]]/gi,
    value: (v) => v.clientFullName,
  },
  {
    pattern: /[([]client'?s?\s*state[)\]]/gi,
    value: (v) => v.clientState,
  },
  {
    pattern: /[([]client'?s?\s*(?:first\s*)?name[)\]]/gi,
    value: (v) => v.clientFirstName,
  },
  // Bare "(name)"/"(Name)" with no "client" prefix — only ever used to mean
  // the client throughout these scripts, never the agent or anyone else.
  {
    pattern: /\(name\)/gi,
    value: (v) => v.clientFirstName,
  },
  {
    pattern: /[([]beneficiary'?s?\s*name[)\]]/gi,
    value: (v) => v.beneficiaryName,
  },
  {
    pattern: /\(beneficiary\)/gi,
    value: (v) => v.beneficiaryName,
  },
  {
    pattern: /\[agent\s*number]/gi,
    value: (v) => v.agentPhone,
  },
  // "(your name)" only appears inside a quoted hypothetical line of the
  // CLIENT's own dialogue ("Hey (your name), ...") — there, "your" is the
  // agent, from the client's point of view.
  {
    pattern: /[([]your\s*name[)\]]/gi,
    value: (v) => v.agentName,
  },
  {
    pattern: /[([]agent(?:\s*name)?[)\]]/gi,
    value: (v) => v.agentName,
  },
];

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function interpolate(html: string, values: ScriptFillValues): string {
  let out = html;
  for (const { pattern, value } of REPLACERS) {
    const filled = value(values);
    if (!filled) continue;
    // Wrapped in its own bracketed, colored span rather than swapped in as
    // plain text — the whole point of a guided script is that an agent can
    // tell at a glance which words are their own live data and which are
    // the fixed script, mid-call, without having to read closely.
    const chip = `<span class="guided-script-fill">[${escapeHtml(filled)}]</span>`;
    out = out.replace(pattern, chip);
  }
  return out;
}
