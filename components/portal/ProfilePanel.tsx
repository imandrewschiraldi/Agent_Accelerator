"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Trash2, Camera, Mail, Users } from "lucide-react";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { StateMultiSelect } from "@/components/shared/StateMultiSelect";
import { optimizableImageUrl } from "@/lib/profileImage";
import { US_STATES } from "@/lib/usStates";
import { TIME_ZONES } from "@/lib/timeZones";
import { ROLE_SWITCH_EMAIL, SwitchableRole } from "@/lib/roleSwitch";
import { dispatchCardLayoutChanged } from "@/lib/cardLayoutEvent";
import { togglePageLayoutBetaAction } from "@/lib/actions/pageLayoutBeta";
import { rankLabelForCompLevel } from "@/lib/promotionRanks";

const PIN_PATTERN = /^\d{4}$/;

/** ISO datetime from the server -> the yyyy-mm-dd shape <input type="date">
 *  expects, or "" for null/undefined. */
function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

type Profile = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "AGENT";
  licensedStates: string[];
  profileImageUrl: string | null;
  compLevel: string | null;
  npn: string | null;
  residentState: string | null;
  timeZone: string | null;
  demoModeEnabled: boolean;
  licenseExpiresAt: string | null;
  eoExpiresAt: string | null;
  amlExpiresAt: string | null;
  managerName: string | null;
};

const ROLE_LABELS: Record<Profile["role"], string> = {
  ADMIN: "Admin",
  MANAGER: "Manager",
  AGENT: "Agent",
};

/** One read-only key/value cell in the profile header's stat row — skipped
 *  entirely (not even an em dash) when there's nothing to show, so an
 *  agent with no manager/NPN/etc. on file doesn't get a row of blanks. */
function StatField({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <span className="font-condensed block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
        {label}
      </span>
      <p className="truncate text-sm font-semibold text-white">{value}</p>
    </div>
  );
}

export function ProfilePanel() {
  const { update: updateSession } = useSession();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [editStates, setEditStates] = useState<string[]>([]);
  const [editNpn, setEditNpn] = useState("");
  const [editResidentState, setEditResidentState] = useState("");
  const [editTimeZone, setEditTimeZone] = useState("");
  const [savingTimeZone, setSavingTimeZone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

  const [hasGoldenInfoPin, setHasGoldenInfoPin] = useState(false);
  const [pinAccountPassword, setPinAccountPassword] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [savingPin, setSavingPin] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinMessage, setPinMessage] = useState<string | null>(null);

  const [carriers, setCarriers] = useState<{ id: string; name: string }[]>([]);
  const [writingEntries, setWritingEntries] = useState<
    { id: string; writingNumber: string; wholesaler: string | null; carrier: { id: string; name: string } }[]
  >([]);
  const [selectedCarrierId, setSelectedCarrierId] = useState("");
  const [writingNumberInput, setWritingNumberInput] = useState("");
  const [wholesalerInput, setWholesalerInput] = useState("");
  const [savingWritingNumber, setSavingWritingNumber] = useState(false);
  const [writingNumberError, setWritingNumberError] = useState<string | null>(null);

  const [editLicenseExpiresAt, setEditLicenseExpiresAt] = useState("");
  const [editEoExpiresAt, setEditEoExpiresAt] = useState("");
  const [editAmlExpiresAt, setEditAmlExpiresAt] = useState("");
  const [savingCompliance, setSavingCompliance] = useState(false);
  const [complianceMessage, setComplianceMessage] = useState<string | null>(null);

  const [togglingDemoMode, setTogglingDemoMode] = useState(false);
  // Agency-wide now (see lib/actions/pageLayoutBeta.ts), not part of this
  // admin's own Profile row — read off the same /api/profile payload
  // AppShell itself polls, rather than a second fetch for the same value.
  const [pageLayoutBetaEnabled, setPageLayoutBetaEnabled] = useState(false);
  const [togglingPageLayoutBeta, setTogglingPageLayoutBeta] = useState(false);

  useEffect(() => {
    fetch("/api/profile")
      .then((res) => res.json())
      .then((data) => {
        setProfile(data.profile);
        setEditStates(data.profile?.licensedStates ?? []);
        setEditNpn(data.profile?.npn ?? "");
        setEditResidentState(data.profile?.residentState ?? "");
        setEditTimeZone(data.profile?.timeZone ?? "");
        setEditLicenseExpiresAt(toDateInputValue(data.profile?.licenseExpiresAt));
        setEditEoExpiresAt(toDateInputValue(data.profile?.eoExpiresAt));
        setEditAmlExpiresAt(toDateInputValue(data.profile?.amlExpiresAt));
        setPageLayoutBetaEnabled(Boolean(data.profile?.pageLayoutBetaEnabled));
        setHasGoldenInfoPin(Boolean(data.profile?.hasGoldenInfoPin));
      });
  }, []);

  function loadWritingEntries() {
    fetch("/api/profile/carrier-writing-numbers")
      .then((res) => res.json())
      .then((data) => setWritingEntries(data.entries ?? []));
  }

  useEffect(() => {
    fetch("/api/portal/carrier-plans")
      .then((res) => res.json())
      .then((data) => {
        const list = (data.carriers ?? []) as { id: string; name: string }[];
        setCarriers(list);
        setSelectedCarrierId((current) => current || list[0]?.id || "");
      });
    loadWritingEntries();
  }, []);

  async function saveCarrierWritingNumber(e: React.FormEvent) {
    e.preventDefault();
    setWritingNumberError(null);
    if (!selectedCarrierId) return setWritingNumberError("Pick a carrier.");
    if (!writingNumberInput.trim()) return setWritingNumberError("Enter a writing number.");

    setSavingWritingNumber(true);
    const res = await fetch("/api/profile/carrier-writing-numbers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        carrierId: selectedCarrierId,
        writingNumber: writingNumberInput.trim(),
        wholesaler: wholesalerInput.trim() || null,
      }),
    });
    const data = await res.json().catch(() => null);
    setSavingWritingNumber(false);
    if (res.ok) {
      setWritingNumberInput("");
      setWholesalerInput("");
      loadWritingEntries();
    } else {
      setWritingNumberError(data?.error ?? "Failed to save writing number.");
    }
  }

  async function saveCompliance(e: React.FormEvent) {
    e.preventDefault();
    setComplianceMessage(null);
    setSavingCompliance(true);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        licenseExpiresAt: editLicenseExpiresAt || null,
        eoExpiresAt: editEoExpiresAt || null,
        amlExpiresAt: editAmlExpiresAt || null,
      }),
    });
    const data = await res.json().catch(() => null);
    setSavingCompliance(false);
    if (res.ok) {
      setComplianceMessage("Saved.");
    } else {
      setComplianceMessage(data?.error ?? "Failed to save.");
    }
  }

  async function deleteCarrierWritingNumber(id: string) {
    await fetch(`/api/profile/carrier-writing-numbers/${id}`, { method: "DELETE" });
    loadWritingEntries();
  }

  async function saveGoldenInfoPin(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    setPinMessage(null);

    if (!PIN_PATTERN.test(newPin)) {
      setPinError("PIN must be exactly 4 digits.");
      return;
    }
    if (newPin !== confirmPin) {
      setPinError("PIN and confirmation don't match.");
      return;
    }

    setSavingPin(true);
    const res = await fetch("/api/profile/golden-info-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountPassword: pinAccountPassword, newPin }),
    });
    const data = await res.json().catch(() => null);
    setSavingPin(false);
    if (res.ok) {
      setHasGoldenInfoPin(true);
      setPinMessage(hasGoldenInfoPin ? "PIN updated." : "PIN set.");
      setPinAccountPassword("");
      setNewPin("");
      setConfirmPin("");
    } else {
      setPinError(data?.error ?? "Failed to save PIN.");
    }
  }

  async function removeGoldenInfoPin() {
    setPinError(null);
    setPinMessage(null);
    if (!pinAccountPassword) {
      setPinError("Enter your account password to remove the PIN lock.");
      return;
    }
    setSavingPin(true);
    const res = await fetch("/api/profile/golden-info-pin", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountPassword: pinAccountPassword }),
    });
    const data = await res.json().catch(() => null);
    setSavingPin(false);
    if (res.ok) {
      setHasGoldenInfoPin(false);
      setPinMessage("PIN lock removed.");
      setPinAccountPassword("");
      setNewPin("");
      setConfirmPin("");
    } else {
      setPinError(data?.error ?? "Failed to remove PIN.");
    }
  }

  async function saveDetails() {
    setSaving(true);
    setError(null);
    setSaveMessage(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        licensedStates: editStates,
        npn: editNpn,
        residentState: editResidentState,
      }),
    });
    setSaving(false);
    if (res.ok) {
      const data = await res.json();
      setProfile(data.profile);
      setSaveMessage("Profile details saved.");
    } else {
      setError("Failed to save profile details.");
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordMessage(null);

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation don't match.");
      return;
    }

    setChangingPassword(true);
    const res = await fetch("/api/profile/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json().catch(() => null);
    setChangingPassword(false);

    if (res.ok) {
      setPasswordMessage("Password updated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } else {
      setPasswordError(data?.error ?? "Failed to update password.");
    }
  }

  async function saveTimeZone(value: string) {
    const previous = editTimeZone;
    // Optimistic: the dropdown already shows `value` the instant it's
    // picked (via `editTimeZone`, below) — `profile.timeZone` itself is
    // only read for display elsewhere on this page, so there's nothing
    // visible left waiting on the round-trip. Rolled back on failure.
    setEditTimeZone(value);
    setSavingTimeZone(true);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timeZone: value || null }),
    });
    setSavingTimeZone(false);
    if (res.ok) {
      const data = await res.json();
      // Patch just this one field rather than swapping in the whole
      // profile object — nothing else in the response actually changed,
      // so there's no reason to force every other card on the page to
      // re-render off the back of a Time Zone save.
      setProfile((prev) =>
        prev ? { ...prev, timeZone: data.profile.timeZone } : prev,
      );
    } else {
      setEditTimeZone(previous);
      setError("Failed to save time zone.");
    }
  }

  async function toggleDemoMode() {
    if (!profile) return;
    const next = !profile.demoModeEnabled;
    setTogglingDemoMode(true);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demoModeEnabled: next }),
    });
    setTogglingDemoMode(false);
    if (res.ok) {
      const data = await res.json();
      setProfile(data.profile);
    } else {
      setError("Failed to toggle Demo Mode.");
    }
  }

  async function togglePageLayoutBeta() {
    const next = !pageLayoutBetaEnabled;
    // Optimistic: flip the switch and the whole shell (this tab included,
    // via the event below) immediately rather than waiting on the save to
    // round-trip first — it almost never fails, so waiting on it before the
    // UI reacts was pure added lag for the common case. Rolled back below on
    // the rare failure.
    setPageLayoutBetaEnabled(next);
    dispatchCardLayoutChanged(next);
    setTogglingPageLayoutBeta(true);
    setError(null);
    try {
      // A Server Function, not a fetch()-based PATCH — see its own doc
      // comment for why that's what actually gets every other already-open
      // or already-prefetched page to pick up the new value instead of
      // being stuck on whatever this flag was the moment that page's nav
      // link was first prefetched.
      await togglePageLayoutBetaAction(next);
    } catch {
      setPageLayoutBetaEnabled(!next);
      dispatchCardLayoutChanged(!next);
      setError("Failed to toggle the new page layout.");
    } finally {
      setTogglingPageLayoutBeta(false);
    }
  }

  async function switchRole(role: SwitchableRole) {
    setSwitching(true);
    setError(null);
    const res = await fetch("/api/profile/switch-role", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      // Passing a (even empty) payload is what makes next-auth POST to the
      // session endpoint instead of just GETing the existing one — only the
      // POST path re-runs the jwt callback with trigger:"update", which is
      // what actually refreshes the token. The jwt callback ignores this
      // payload and re-reads the DB directly, so its contents don't matter.
      await updateSession({ role });
      // Hard navigation, not router.push — the new session cookie needs a
      // fresh request through the middleware, and a client-side push here
      // can race the just-applied session update. Stays on Profile itself
      // (not the unified Portal dashboard) so switching roles doesn't also
      // kick you off the page you were just on.
      window.location.href = "/profile";
    } else {
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "Failed to switch role.");
      setSwitching(false);
    }
  }

  async function handlePictureChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/profile/picture", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    setUploading(false);
    if (res.ok) {
      setProfile((prev) =>
        prev ? { ...prev, profileImageUrl: data.profileImageUrl } : prev,
      );
    } else {
      setError(data.error ?? "Failed to upload picture.");
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  if (!profile) {
    // Shaped like the real header Card (avatar + name/role + the stat
    // row) rather than a single line of text, so the client-side
    // `/api/profile` fetch resolving doesn't snap the page from one tiny
    // line up to the full multi-card layout — that jump got a lot more
    // noticeable once the header grew a stat row (NPN/state/comp
    // level/time zone/manager) instead of just the old name/email block.
    return (
      <div className="space-y-6">
        <Card>
          <div className="flex items-start gap-4">
            <div className="h-20 w-20 shrink-0 animate-pulse rounded-full bg-surface2" />
            <div className="min-w-0 space-y-2 pt-1">
              <div className="h-5 w-40 animate-pulse rounded bg-surface2" />
              <div className="h-3.5 w-52 animate-pulse rounded bg-surface2" />
              <div className="h-7 w-32 animate-pulse rounded-full bg-surface2" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-border pt-5 sm:grid-cols-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <div
                  className="h-2.5 w-16 animate-pulse rounded bg-surface2"
                  style={{ animationDelay: `${i * 50}ms` }}
                />
                <div
                  className="h-4 w-20 animate-pulse rounded bg-surface2"
                  style={{ animationDelay: `${i * 50}ms` }}
                />
              </div>
            ))}
          </div>
        </Card>
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl bg-surface2"
            style={{ animationDelay: `${(i + 5) * 75}ms` }}
          />
        ))}
      </div>
    );
  }

  const avatarSrc = optimizableImageUrl(profile.profileImageUrl);

  const compLevelLabel = profile.compLevel
    ? `${rankLabelForCompLevel(profile.compLevel) ?? profile.compLevel}${
        rankLabelForCompLevel(profile.compLevel) ? ` (${profile.compLevel})` : ""
      }`
    : null;

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <button
              type="button"
              data-tour="profile-picture-button"
              onClick={() => fileInputRef.current?.click()}
              className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-[1.5px] border-copper-dim-gradient bg-surface"
              title="Change profile picture"
            >
              {avatarSrc ? (
                // A raw <img> would decode the picture at full upload
                // resolution — a large phone photo can be big enough to crash
                // a memory-constrained mobile WebView (especially the
                // installed iOS Home Screen app) over an 80px avatar.
                // next/image routes it through Vercel's optimizer first — but
                // only for a URL it's actually configured to optimize;
                // anything else throws at render and takes the whole page
                // down with it, so that case falls back to the plain initial.
                <Image
                  src={avatarSrc}
                  alt=""
                  width={80}
                  height={80}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-muted">
                  {profile.name.charAt(0).toUpperCase()}
                </span>
              )}
            </button>
            <div className="min-w-0 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-xl font-extrabold text-white">{profile.name}</p>
                <span className="font-condensed inline-flex items-center rounded-full border border-copper-dim-gradient bg-copper-gradient-08 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.08em] text-[var(--copper-metal)] uppercase">
                  {ROLE_LABELS[profile.role]}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-muted">
                <Mail className="h-3.5 w-3.5 shrink-0" />
                {profile.email}
              </p>
              <button
                type="button"
                className="font-condensed mt-3 inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-[11px] font-bold tracking-[0.08em] text-muted uppercase transition-colors hover:border-copper-dim-gradient hover:text-foreground disabled:opacity-50"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                <Camera className="h-3.5 w-3.5" />
                {uploading ? "Uploading..." : "Change Photo"}
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handlePictureChange}
            />
          </div>

          {profile.email === ROLE_SWITCH_EMAIL && (
            <div className="shrink-0">
              <span className="font-condensed block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
                Switch View
              </span>
              <div className="mt-1 flex flex-wrap gap-2">
                {(["ADMIN", "MANAGER"] as const).map((role) => (
                  <Button
                    key={role}
                    variant={profile.role === role ? "ghost" : "secondary"}
                    onClick={() => switchRole(role)}
                    disabled={switching || profile.role === role}
                  >
                    {switching ? "Switching..." : ROLE_LABELS[role]}
                  </Button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-border pt-5 sm:grid-cols-4">
          <StatField label="NPN" value={profile.npn} />
          <StatField label="Resident State" value={profile.residentState} />
          <StatField
            label="Licensed States"
            value={profile.licensedStates.length > 0 ? `${profile.licensedStates.length} states` : null}
          />
          <StatField label="Compensation Level" value={compLevelLabel} />
          <div>
            <span className="font-condensed block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              Time Zone
            </span>
            <Select
              value={editTimeZone}
              onChange={(e) => saveTimeZone(e.target.value)}
              disabled={savingTimeZone}
              className="mt-1 text-sm"
            >
              <option value="">Browser default</option>
              {TIME_ZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </Select>
          </div>
          {profile.managerName && (
            <div>
              <span className="font-condensed block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
                Manager
              </span>
              <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-white">
                <Users className="h-3.5 w-3.5 shrink-0 text-muted" />
                {profile.managerName}
              </p>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Demo Mode</CardTitle>
        </CardHeader>
        <div className="flex items-start justify-between gap-4">
          <p className="max-w-md text-sm text-muted">
            Shows realistic-looking fake production across your Dashboard, Book
            of Business, and Leaderboard row — useful when demoing the system to
            someone. It&apos;s only ever what appears on your own screen:
            nothing fake is ever written to the real data, and no one
            else&apos;s view is affected.
          </p>
          <Button
            variant={profile.demoModeEnabled ? "ghost" : "secondary"}
            onClick={toggleDemoMode}
            disabled={togglingDemoMode}
          >
            {togglingDemoMode
              ? "Saving..."
              : profile.demoModeEnabled
                ? "On — Turn Off"
                : "Off — Turn On"}
          </Button>
        </div>
      </Card>

      {profile.role === "ADMIN" && (
        <Card>
          <CardHeader>
            <CardTitle>New Page Layout (Beta)</CardTitle>
          </CardHeader>
          <div className="flex items-start justify-between gap-4">
            <p className="max-w-md text-sm text-muted">
              Switches every agent to the rounded &ldquo;overlay card&rdquo;
              page shell instead of today&apos;s full-bleed layout, in dark,
              light, and green mode alike — applies account-wide the moment you
              flip it, for every agent, not just your own view. Flip it back any
              time.
            </p>
            <Button
              variant={pageLayoutBetaEnabled ? "ghost" : "secondary"}
              onClick={togglePageLayoutBeta}
              disabled={togglingPageLayoutBeta}
            >
              {togglingPageLayoutBeta
                ? "Saving..."
                : pageLayoutBetaEnabled
                  ? "On — Turn Off"
                  : "Off — Turn On"}
            </Button>
          </div>
        </Card>
      )}

      {(profile.role === "AGENT" || profile.role === "MANAGER") && (
        <Card>
          <CardHeader>
            <CardTitle>Professional Details</CardTitle>
          </CardHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
                NPN (National Producer Number)
              </label>
              <Input
                value={editNpn}
                onChange={(e) => setEditNpn(e.target.value)}
                placeholder="e.g. 1234567"
              />
            </div>
            <div>
              <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
                Resident State
              </label>
              <Select
                value={editResidentState}
                onChange={(e) => setEditResidentState(e.target.value)}
              >
                <option value="">Select state...</option>
                {US_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="mt-4">
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              Licensed States
            </label>
            <StateMultiSelect value={editStates} onChange={setEditStates} />
          </div>

          <Button className="mt-4" onClick={saveDetails} disabled={saving}>
            {saving ? "Saving..." : "Save Details"}
          </Button>
          {saveMessage && (
            <p className="mt-2 text-sm text-teal-light">{saveMessage}</p>
          )}
        </Card>
      )}

      {error && <p className="text-sm text-red-light">{error}</p>}

      <Card>
        <CardHeader>
          <CardTitle>Golden Info PIN Lock</CardTitle>
        </CardHeader>
        <p className="mb-4 max-w-sm text-sm text-muted">
          {hasGoldenInfoPin
            ? "A PIN is currently required to view the SSN, bank, and driver's license fields on your leads' Client Suitability Sheets."
            : "Optional — require a 4-digit PIN before the SSN, bank, and driver's license fields on your leads' Client Suitability Sheets are shown."}
        </p>
        <form onSubmit={saveGoldenInfoPin} className="max-w-sm space-y-4">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              Account Password
            </label>
            <Input
              type="password"
              autoComplete="current-password"
              value={pinAccountPassword}
              onChange={(e) => setPinAccountPassword(e.target.value)}
              required
            />
          </div>
          <div className="flex gap-3">
            <div>
              <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
                {hasGoldenInfoPin ? "New PIN" : "PIN"}
              </label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                className="w-24 text-center tracking-widest"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                required
              />
            </div>
            <div>
              <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
                Confirm PIN
              </label>
              <Input
                type="password"
                inputMode="numeric"
                maxLength={4}
                className="w-24 text-center tracking-widest"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                required
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={savingPin}>
              {savingPin ? "Saving..." : hasGoldenInfoPin ? "Update PIN" : "Set PIN"}
            </Button>
            {hasGoldenInfoPin && (
              <Button type="button" variant="ghost" onClick={removeGoldenInfoPin} disabled={savingPin}>
                Remove PIN Lock
              </Button>
            )}
          </div>
          {pinMessage && <p className="text-sm text-teal-light">{pinMessage}</p>}
          {pinError && <p className="text-sm text-red-light">{pinError}</p>}
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Licenses, E&amp;O &amp; Writing Numbers</CardTitle>
        </CardHeader>
        <p className="mb-4 max-w-sm text-sm text-muted">
          Keep your license, E&amp;O, and AML expiration dates and your per-carrier producer/writing
          numbers on file here — the notification bell reminds you before any of these lapse.
        </p>

        <form onSubmit={saveCompliance} className="mb-6 max-w-sm space-y-3 border-b border-border pb-5">
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              License Expires
            </span>
            <input
              type="date"
              value={editLicenseExpiresAt}
              onChange={(e) => setEditLicenseExpiresAt(e.target.value)}
              className="h-9 w-full rounded-lg border-copper-focus-gradient bg-surface px-2 text-sm text-foreground focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              E&amp;O Expires
            </span>
            <input
              type="date"
              value={editEoExpiresAt}
              onChange={(e) => setEditEoExpiresAt(e.target.value)}
              className="h-9 w-full rounded-lg border-copper-focus-gradient bg-surface px-2 text-sm text-foreground focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              AML Expires
            </span>
            <input
              type="date"
              value={editAmlExpiresAt}
              onChange={(e) => setEditAmlExpiresAt(e.target.value)}
              className="h-9 w-full rounded-lg border-copper-focus-gradient bg-surface px-2 text-sm text-foreground focus:outline-none"
            />
          </label>
          <Button type="submit" disabled={savingCompliance}>
            {savingCompliance ? "Saving..." : "Save"}
          </Button>
          {complianceMessage && <p className="text-sm text-muted">{complianceMessage}</p>}
        </form>

        <form onSubmit={saveCarrierWritingNumber} className="mb-5 flex max-w-sm flex-col gap-3">
          <Select value={selectedCarrierId} onChange={(e) => setSelectedCarrierId(e.target.value)}>
            {carriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Input
            placeholder="Writing number"
            value={writingNumberInput}
            onChange={(e) => setWritingNumberInput(e.target.value)}
          />
          <Input
            placeholder="Wholesaler / upline (optional, e.g. Pinnacle)"
            value={wholesalerInput}
            onChange={(e) => setWholesalerInput(e.target.value)}
          />
          <Button type="submit" disabled={savingWritingNumber || !selectedCarrierId}>
            {savingWritingNumber ? "Saving..." : "Save"}
          </Button>
          {writingNumberError && <p className="text-sm text-red-light">{writingNumberError}</p>}
        </form>

        {writingEntries.length > 0 && (
          <div className="max-w-sm space-y-1.5">
            {writingEntries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center gap-2 rounded-md border border-border/60 px-3 py-1.5 text-sm"
              >
                <span className="flex-1 text-white">
                  {entry.carrier.name} <span className="text-muted">— {entry.writingNumber}</span>
                  {entry.wholesaler && <span className="text-muted"> ({entry.wholesaler})</span>}
                </span>
                <button
                  type="button"
                  onClick={() => deleteCarrierWritingNumber(entry.id)}
                  aria-label={`Remove ${entry.carrier.name} writing number`}
                  className="text-muted hover:text-red-light"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change Password</CardTitle>
        </CardHeader>
        <form onSubmit={changePassword} className="max-w-sm space-y-4">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              Current Password
            </label>
            <Input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              New Password
            </label>
            <Input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              Confirm New Password
            </label>
            <Input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={changingPassword}>
            {changingPassword ? "Saving..." : "Update Password"}
          </Button>
          {passwordMessage && (
            <p className="text-sm text-teal-light">{passwordMessage}</p>
          )}
          {passwordError && (
            <p className="text-sm text-red-light">{passwordError}</p>
          )}
        </form>
      </Card>
    </div>
  );
}
