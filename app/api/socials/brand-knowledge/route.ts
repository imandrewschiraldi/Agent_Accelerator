import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const MAX_PHRASES = 20;
const MAX_PHRASE_LENGTH = 120;

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const profile = await db.socialBrandProfile.findUnique({
    where: { userId: guard.session.user.id },
  });

  return NextResponse.json({
    tone: profile?.tone ?? "",
    goToPhrases: profile?.goToPhrases ?? [],
    avoidPhrases: profile?.avoidPhrases ?? [],
    complianceNotes: profile?.complianceNotes ?? "",
    updatedAt: profile?.updatedAt ?? null,
  });
}

function sanitizePhrases(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim().slice(0, MAX_PHRASE_LENGTH))
    .slice(0, MAX_PHRASES);
}

export async function PATCH(request: Request) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = (await request.json().catch(() => null)) as {
    tone?: string;
    goToPhrases?: string[];
    avoidPhrases?: string[];
    complianceNotes?: string;
  } | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const tone = typeof body.tone === "string" ? body.tone.trim().slice(0, 2000) : "";
  const complianceNotes = typeof body.complianceNotes === "string" ? body.complianceNotes.trim().slice(0, 2000) : "";
  const goToPhrases = sanitizePhrases(body.goToPhrases);
  const avoidPhrases = sanitizePhrases(body.avoidPhrases);

  const profile = await db.socialBrandProfile.upsert({
    where: { userId: guard.session.user.id },
    update: { tone: tone || null, goToPhrases, avoidPhrases, complianceNotes: complianceNotes || null },
    create: {
      userId: guard.session.user.id,
      tone: tone || null,
      goToPhrases,
      avoidPhrases,
      complianceNotes: complianceNotes || null,
    },
  });

  return NextResponse.json({
    tone: profile.tone ?? "",
    goToPhrases: profile.goToPhrases,
    avoidPhrases: profile.avoidPhrases,
    complianceNotes: profile.complianceNotes ?? "",
    updatedAt: profile.updatedAt,
  });
}
