import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import type { CustomFieldType, PipelinePhase } from "@prisma/client";

// One-time (but safe to re-run) setup covering the gap between this app's
// existing Lead/Policy columns (first/last name, email, phone, age, DOB,
// source, tags, address, the full Client Suitability Sheet, the mortgage
// section, the 3 coverage options, existing-life-insurance questions,
// beneficiary, SSN/driver's license — all already real columns, see
// prisma/schema.prisma's Lead model) and the fuller GoHighLevel life
// insurance field list the account owner asked to have added. Only the
// fields genuinely missing from that schema are seeded here, as
// admin-manageable Custom Fields (see /admin/custom-fields) rather than
// new hardcoded columns — same "write once, admin can edit/remove later
// without a code change" reasoning as every other seed route in this app.
//
// LEAD phase = fields about the person/household. CLIENT phase = fields
// about a specific Policy — the 3 near-duplicate "Mortgage Protection /
// Final Expense / Annuity Policy Info" sections in GoHighLevel's flat
// field list collapse into ONE set of CLIENT-phase fields here, since
// this app already has a real normalized Policy row per product instead
// of GoHighLevel's one-contact-record-holds-every-product-type model.
const LEAD_FIELDS: { name: string; type: CustomFieldType; options?: string[] }[] = [
  { name: "Time Zone", type: "TEXT" },
  { name: "Business Name", type: "TEXT" },
  { name: "Medicare Beneficiary Identifier (MBI)", type: "TEXT" },
  { name: "Mortgage Balance", type: "TEXT" },
  { name: "Mortgage Start Date", type: "DATE" },
  { name: "Mortgage End Date", type: "DATE" },
  { name: "Mortgage Term Remaining", type: "TEXT" },
  { name: "Mortgage Loan Type", type: "SELECT", options: ["Conventional", "FHA", "VA", "USDA", "Other"] },
  { name: "Pay Extra Toward Mortgage?", type: "CHECKBOX" },
  { name: "Mortgage Payoff Offset Plan", type: "TEXT" },
  { name: "Mortgage Payoff Offset Amount", type: "NUMBER" },
  { name: "Funeral Preference", type: "SELECT", options: ["Burial", "Cremation", "Undecided"] },
  { name: "Ceremony Location", type: "TEXT" },
  { name: "Casket Request", type: "TEXT" },
  { name: "Urn Request", type: "TEXT" },
  { name: "Wedding Anniversary", type: "DATE" },
  { name: "Child 1 Name", type: "TEXT" },
  { name: "Child 1 Birthday", type: "DATE" },
  { name: "Child 2 Name", type: "TEXT" },
  { name: "Child 2 Birthday", type: "DATE" },
  { name: "Child 3 Name", type: "TEXT" },
  { name: "Child 3 Birthday", type: "DATE" },
  { name: "Pet Name(s)", type: "TEXT" },
  { name: "Survivorship Predicted Income", type: "TEXT" },
  { name: "Debt", type: "TEXT" },
  { name: "Favorite Hobbies & Interests", type: "TEXT" },
  { name: "Favorite Color", type: "TEXT" },
  { name: "Favorite Sports Teams", type: "TEXT" },
  { name: "Old Medications / Last Taken", type: "TEXT" },
];

const CLIENT_FIELDS: { name: string; type: CustomFieldType; options?: string[] }[] = [
  {
    name: "Policy Grading",
    type: "SELECT",
    options: ["Preferred Plus", "Preferred", "Standard Plus", "Standard", "Substandard / Graded", "Guaranteed Issue"],
  },
  { name: "Rider", type: "TEXT" },
  { name: "Length of Coverage", type: "TEXT" },
  { name: "Living Benefits", type: "CHECKBOX" },
  { name: "Policy Owner", type: "SELECT", options: ["Self", "Spouse", "Trust", "Other"] },
  { name: "Owner Name & Relation (if Other)", type: "TEXT" },
  { name: "Submitted to Lead Vendor", type: "TEXT" },
];

export async function POST() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  let seeded = 0;
  for (const [phase, fields] of [
    ["LEAD", LEAD_FIELDS],
    ["CLIENT", CLIENT_FIELDS],
  ] as [PipelinePhase, typeof LEAD_FIELDS][]) {
    const last = await db.customFieldDefinition.findFirst({
      where: { phase },
      orderBy: { order: "desc" },
      select: { order: true },
    });
    let nextOrder = (last?.order ?? -1) + 1;

    for (const field of fields) {
      const existing = await db.customFieldDefinition.findUnique({
        where: { phase_name: { phase, name: field.name } },
      });
      if (existing) continue;
      await db.customFieldDefinition.create({
        data: {
          phase,
          name: field.name,
          type: field.type,
          options: field.options ?? [],
          order: nextOrder++,
        },
      });
      seeded++;
    }
  }

  return NextResponse.json({ seeded });
}
