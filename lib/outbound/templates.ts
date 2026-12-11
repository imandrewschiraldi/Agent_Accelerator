import type { Contact } from "@prisma/client";

/** Fields a {{merge_chip}} in a campaign step or appointment template can
 *  reference — the contact's own mapped columns plus anything that landed
 *  in `extra` (keyed exactly as the sheet/CSV header read it), plus the
 *  agent's own name for a line like "Andrew's calendars book up fast". */
export function renderTemplate(
  template: string,
  contact: Pick<
    Contact,
    "firstName" | "lastName" | "city" | "state" | "productInterest" | "extra"
  >,
  agentName: string,
): string {
  const extra = (contact.extra ?? {}) as Record<string, string>;
  const fields: Record<string, string> = {
    firstName: contact.firstName,
    lastName: contact.lastName,
    city: contact.city ?? "",
    state: contact.state ?? "",
    productInterest: contact.productInterest ?? "",
    agentName,
    ...extra,
  };
  return template.replace(/\{\{\s*([\w ]+?)\s*\}\}/g, (match, key: string) => {
    const normalizedKey = Object.keys(fields).find(
      (k) => k.toLowerCase() === key.trim().toLowerCase(),
    );
    return normalizedKey ? fields[normalizedKey] : match;
  });
}
