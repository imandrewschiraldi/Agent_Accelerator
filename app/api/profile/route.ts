import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { hasVaultAccess } from "@/lib/vault";
import { getAgencySettings } from "@/lib/agencySettings";

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const user = await db.user.findUnique({
    where: { id: guard.session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      licensedStates: true,
      profileImageUrl: true,
      compLevel: true,
      npn: true,
      residentState: true,
      timeZone: true,
      demoModeEnabled: true,
      licenseExpiresAt: true,
      eoExpiresAt: true,
      amlExpiresAt: true,
      createdAt: true,
      vaultEnabled: true,
      vaultAccessStartedAt: true,
      agencyDashboardEnabled: true,
      recruitingRadarEnabled: true,
      f90EnrolledAt: true,
      tourCompletedAt: true,
      goldenInfoPinHash: true,
      manager: { select: { name: true } },
    },
  });

  if (!user) return NextResponse.json({ profile: null });

  const { createdAt, vaultEnabled, vaultAccessStartedAt, f90EnrolledAt, goldenInfoPinHash, manager, ...profile } = user;
  const { leaderboardEnabled, pageLayoutBetaEnabled } =
    await getAgencySettings();
  return NextResponse.json({
    profile: {
      ...profile,
      managerName: manager?.name ?? null,
      f90Enrolled: f90EnrolledAt !== null,
      hasGoldenInfoPin: goldenInfoPinHash !== null,
      hasVaultAccess: hasVaultAccess({
        createdAt,
        vaultEnabled,
        vaultAccessStartedAt,
      }),
      leaderboardEnabled,
      // Agency-wide now (see lib/actions/pageLayoutBeta.ts), not a per-user
      // field — carried in the same /api/profile payload AppShell already
      // polls on mount, so every role (not just the admin who can change
      // it) picks up the current value without its own dedicated fetch.
      pageLayoutBetaEnabled,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = await req.json();
  const {
    licensedStates,
    npn,
    residentState,
    timeZone,
    demoModeEnabled,
    licenseExpiresAt,
    eoExpiresAt,
    amlExpiresAt,
  } = body as {
    licensedStates?: string[];
    npn?: string | null;
    residentState?: string | null;
    timeZone?: string | null;
    demoModeEnabled?: boolean;
    licenseExpiresAt?: string | null;
    eoExpiresAt?: string | null;
    amlExpiresAt?: string | null;
  };

  if (timeZone) {
    try {
      // Intl throws RangeError for a string that isn't a real IANA zone —
      // cheapest way to validate one without shipping a static zone list.
      Intl.DateTimeFormat(undefined, { timeZone });
    } catch {
      return NextResponse.json({ error: "Invalid time zone" }, { status: 400 });
    }
  }

  function parseExpiration(raw: string | null | undefined): { value: Date | null | undefined; error?: string } {
    if (raw === undefined) return { value: undefined };
    if (raw === null || raw === "") return { value: null };
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return { value: undefined, error: "Invalid expiration date" };
    return { value: date };
  }
  const parsedLicense = parseExpiration(licenseExpiresAt);
  const parsedEo = parseExpiration(eoExpiresAt);
  const parsedAml = parseExpiration(amlExpiresAt);
  const expirationError = parsedLicense.error ?? parsedEo.error ?? parsedAml.error;
  if (expirationError) {
    return NextResponse.json({ error: expirationError }, { status: 400 });
  }

  // Comp level and role are admin-only (set via /api/admin/agents/[id]) and
  // deliberately not accepted here. The page-layout beta toggle is set
  // agency-wide via togglePageLayoutBetaAction, not per profile.
  const user = await db.user.update({
    where: { id: guard.session.user.id },
    data: {
      ...(licensedStates !== undefined
        ? { licensedStates: licensedStates.map((s) => s.toUpperCase()) }
        : {}),
      ...(npn !== undefined ? { npn: npn?.trim() || null } : {}),
      ...(residentState !== undefined
        ? { residentState: residentState?.trim().toUpperCase() || null }
        : {}),
      ...(timeZone !== undefined ? { timeZone: timeZone || null } : {}),
      ...(demoModeEnabled !== undefined ? { demoModeEnabled } : {}),
      ...(parsedLicense.value !== undefined ? { licenseExpiresAt: parsedLicense.value } : {}),
      ...(parsedEo.value !== undefined ? { eoExpiresAt: parsedEo.value } : {}),
      ...(parsedAml.value !== undefined ? { amlExpiresAt: parsedAml.value } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      licensedStates: true,
      profileImageUrl: true,
      compLevel: true,
      npn: true,
      residentState: true,
      timeZone: true,
      demoModeEnabled: true,
      agencyDashboardEnabled: true,
      recruitingRadarEnabled: true,
      licenseExpiresAt: true,
      eoExpiresAt: true,
      amlExpiresAt: true,
    },
  });

  return NextResponse.json({ profile: user });
}
