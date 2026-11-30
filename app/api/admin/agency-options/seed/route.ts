import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { slugify } from "@/lib/agencyOptions";
import { SUGGESTED_TAGS } from "@/lib/suggestedTags";
import { LEAD_TYPES, LEAD_TYPE_LABELS } from "@/lib/leadType";

// One-time (but safe to re-run) setup for the admin-manageable Tags/Lead
// Types/Lead Sources feature — same "upsert everything, never touch what
// already exists" shape as /api/admin/pipeline/seed-stages. Populates:
//  - every tag from lib/suggestedTags.ts's old static list (now the seed
//    source only — TagCombobox reads from the DB going forward)
//  - the 7 built-in LeadType enum values, so they show up in the same
//    admin screen and agent pickers as any admin/agent-added custom type
//  - "Truckers", the first custom Lead Type requested
//  - the real Lead Source list already hardcoded in AddContactModal.tsx's
//    old SOURCE_OPTIONS array (now the seed source only — the Contacts
//    page reads from the DB going forward)
// All seeded as isGlobal (agency-wide), owned by whichever admin runs this.
const STARTER_LEAD_SOURCES = [
  "Facebook Ad",
  "Direct Mail",
  "Digital",
  "Aged Lead",
  "Referral",
  "Goat Leads",
  "FOMO Leads",
  "Titan Leads",
  "Aria",
  "Proven Lead Solutions",
  "I Love Leads",
  "VA Appointment",
  "SMS Appointment",
  "Other",
];
const CUSTOM_LEAD_TYPES = ["Truckers"];

export async function POST() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;
  const ownerId = guard.session.user.id;

  let tagsSeeded = 0;
  for (const tag of SUGGESTED_TAGS) {
    const key = slugify(tag.key);
    const existing = await db.agencyOption.findFirst({ where: { kind: "TAG", key } });
    if (existing) continue;
    await db.agencyOption.create({
      data: {
        kind: "TAG",
        label: tag.key,
        key,
        category: tag.category,
        colorToken: tag.color,
        ownerId,
        isGlobal: true,
      },
    });
    tagsSeeded++;
  }

  let leadTypesSeeded = 0;
  for (const [index, leadType] of LEAD_TYPES.entries()) {
    // Built-in types keep their exact enum value as `key` (not slugified)
    // so write paths can cheaply tell "this option is one of the 7
    // built-ins" via isLeadType(option.key) and keep the legacy Lead/
    // Policy.leadType enum column in sync — see those models' own
    // leadTypeOptionId doc comments.
    const key = leadType;
    const existing = await db.agencyOption.findFirst({ where: { kind: "LEAD_TYPE", key } });
    if (existing) continue;
    await db.agencyOption.create({
      data: {
        kind: "LEAD_TYPE",
        label: LEAD_TYPE_LABELS[leadType],
        key,
        order: index,
        ownerId,
        isGlobal: true,
      },
    });
    leadTypesSeeded++;
  }

  for (const [index, label] of CUSTOM_LEAD_TYPES.entries()) {
    const key = slugify(label);
    const existing = await db.agencyOption.findFirst({ where: { kind: "LEAD_TYPE", key } });
    if (existing) continue;
    await db.agencyOption.create({
      data: {
        kind: "LEAD_TYPE",
        label,
        key,
        order: LEAD_TYPES.length + index,
        ownerId,
        isGlobal: true,
      },
    });
    leadTypesSeeded++;
  }

  let sourcesSeeded = 0;
  for (const [index, label] of STARTER_LEAD_SOURCES.entries()) {
    const key = slugify(label);
    const existing = await db.agencyOption.findFirst({ where: { kind: "LEAD_SOURCE", key } });
    if (existing) continue;
    await db.agencyOption.create({
      data: { kind: "LEAD_SOURCE", label, key, order: index, ownerId, isGlobal: true },
    });
    sourcesSeeded++;
  }

  return NextResponse.json({ tagsSeeded, leadTypesSeeded, sourcesSeeded });
}
