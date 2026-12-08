import "server-only";
import { createSign } from "node:crypto";
import { googleServiceAccount } from "@/lib/integrations";

// Reads (and, for the Data tab, writes) Google Sheets with the company's
// service account (Integrations page, or the GOOGLE_SERVICE_ACCOUNT_* env vars).
// Each agent shares their sheet with its email: Viewer is enough for syncing;
// Editor lets them edit cells from the Lead Data tab.

const tokenCache = new Map<string, { token: string; expires: number }>();

function b64url(input: Buffer | string) {
  return Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function accessToken(orgId: string): Promise<{ token: string; email: string }> {
  const account = await googleServiceAccount(orgId);
  if (!account) throw new Error("The Google service account isn't set up yet. An admin adds it on the Integrations page.");
  const { email, privateKey } = account;
  const cached = tokenCache.get(email);
  if (cached && cached.expires > Date.now() + 60_000) return { token: cached.token, email };

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: email,
      scope: [
        "https://www.googleapis.com/auth/spreadsheets",
        "https://www.googleapis.com/auth/drive.metadata.readonly",
        // Booking calls: only calendars an agent shared with the service account.
        "https://www.googleapis.com/auth/calendar.events",
        "https://www.googleapis.com/auth/calendar.freebusy",
      ].join(" "),
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const assertion = `${header}.${claims}.${b64url(signer.sign(privateKey))}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`Google auth failed: ${res.status} ${await res.text()}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache.set(email, { token: json.access_token, expires: Date.now() + json.expires_in * 1000 });
  return { token: json.access_token, email };
}

/** Google Calendar call, with an error that says how to share the calendar. */
export function googleCalendar<T>(orgId: string, url: string, init?: { method: string; body: unknown }) {
  return google<T>(orgId, url, init, (email, status) =>
    `Google can't open this calendar (${status}). In Google Calendar, share it with ${email} and choose "Make changes to events".`,
  );
}

/** Accepts a bare sheet ID or a full docs.google.com URL. */
export function parseSheetId(input: string): string | null {
  const trimmed = input.trim();
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(trimmed);
  if (m) return m[1];
  return /^[a-zA-Z0-9-_]{20,}$/.test(trimmed) ? trimmed : null;
}

export interface SheetRead {
  title: string;
  tab: string;
  rows: string[][];
  modifiedAt: string | null;
}

async function google<T>(
  orgId: string,
  url: string,
  init?: { method: string; body: unknown },
  denied?: (email: string, status: number) => string,
): Promise<T> {
  const { token, email } = await accessToken(orgId);
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (res.status === 403 || res.status === 404) {
    if (denied) throw new Error(denied(email, res.status));
    throw new Error(
      `Google can't open this sheet (${res.status}). Share it with ${email} (Viewer to sync, Editor to edit from the Data tab).`,
    );
  }
  if (!res.ok) throw new Error(`Google API ${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

export async function readGoogleSheet(orgId: string, sheetId: string, tab?: string | null): Promise<SheetRead> {
  const meta = await google<{ properties: { title: string }; sheets: { properties: { title: string } }[] }>(
    orgId,
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=properties.title,sheets.properties.title`,
  );
  const tabName = tab && meta.sheets.some((s) => s.properties.title === tab) ? tab : meta.sheets[0]?.properties.title;
  if (!tabName) throw new Error("The spreadsheet has no tabs");

  const values = await google<{ values?: string[][] }>(
    orgId,
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(`'${tabName}'`)}?valueRenderOption=FORMATTED_VALUE`,
  );

  let modifiedAt: string | null = null;
  try {
    const file = await google<{ modifiedTime?: string }>(
      orgId,
      `https://www.googleapis.com/drive/v3/files/${sheetId}?fields=modifiedTime&supportsAllDrives=true`,
    );
    modifiedAt = file.modifiedTime ?? null;
  } catch {
    // Drive metadata is a nice-to-have for the "last updated" label.
  }

  return { title: meta.properties.title, tab: tabName, rows: values.values ?? [], modifiedAt };
}

/** Column index (0-based) to A1 letters: 0 -> A, 26 -> AA. */
export function columnLetter(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** Writes one cell (row/col 0-based, row 0 = header row). */
export async function writeGoogleCell(orgId: string, sheetId: string, tab: string, row: number, col: number, value: string) {
  const range = `'${tab}'!${columnLetter(col)}${row + 1}`;
  await google(
    orgId,
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    { method: "PUT", body: { range, values: [[value]] } },
  );
}

/** Checks the service account can open the sheet, and whether it can edit it. */
export async function checkSheetAccess(orgId: string, sheetId: string): Promise<{ title: string; canEdit: boolean; tabs: string[] }> {
  const meta = await google<{ properties: { title: string }; sheets: { properties: { title: string } }[] }>(
    orgId,
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=properties.title,sheets.properties.title`,
  );
  let canEdit = false;
  try {
    const file = await google<{ capabilities?: { canEdit?: boolean } }>(
      orgId,
      `https://www.googleapis.com/drive/v3/files/${sheetId}?fields=capabilities(canEdit)&supportsAllDrives=true`,
    );
    canEdit = !!file.capabilities?.canEdit;
  } catch {
    canEdit = false;
  }
  return { title: meta.properties.title, canEdit, tabs: meta.sheets.map((s) => s.properties.title) };
}

/**
 * Registers a Drive push-notification channel so Google pings us when the
 * sheet changes. Google caps file channels at about a day; the cron renews.
 */
export async function watchSheet(orgId: string, sheetId: string, channelId: string, token: string) {
  const address = `${process.env.APP_URL}/api/webhooks/google-drive`;
  const expiration = Date.now() + 24 * 60 * 60 * 1000;
  return google<{ id: string; resourceId: string; expiration?: string }>(
    orgId,
    `https://www.googleapis.com/drive/v3/files/${sheetId}/watch?supportsAllDrives=true`,
    { method: "POST", body: { id: channelId, type: "web_hook", address, token, expiration } },
  );
}

export async function stopWatch(orgId: string, channelId: string, resourceId: string) {
  try {
    await google(orgId, `https://www.googleapis.com/drive/v3/channels/stop`, { method: "POST", body: { id: channelId, resourceId } });
  } catch {
    // Already expired or stopped.
  }
}

/** Confirms a service account can sign in to Google. Throws with Google's message if not. */
export async function testServiceAccount(orgId: string): Promise<string> {
  return (await accessToken(orgId)).email;
}
