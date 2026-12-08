import "server-only";
import { createSign } from "node:crypto";

// Reads (and, for the Data tab, writes) Google Sheets with one service
// account. Each agent shares their sheet with GOOGLE_SERVICE_ACCOUNT_EMAIL:
// Viewer is enough for syncing; Editor lets them edit cells from the Data tab.

let tokenCache: { token: string; expires: number } | null = null;

function b64url(input: Buffer | string) {
  return Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function accessToken(): Promise<string> {
  if (tokenCache && tokenCache.expires > Date.now() + 60_000) return tokenCache.token;
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!email || !privateKey) throw new Error("Google service account is not configured");

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: email,
      scope: "https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.metadata.readonly",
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
  tokenCache = { token: json.access_token, expires: Date.now() + json.expires_in * 1000 };
  return json.access_token;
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

async function google<T>(url: string, init?: { method: string; body: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  if (res.status === 403 || res.status === 404) {
    throw new Error(
      `Google can't open this sheet (${res.status}). Share it with ${process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL} (Viewer to sync, Editor to edit from the Data tab).`,
    );
  }
  if (!res.ok) throw new Error(`Google API ${res.status}: ${await res.text()}`);
  return (await res.json()) as T;
}

export async function readGoogleSheet(sheetId: string, tab?: string | null): Promise<SheetRead> {
  const meta = await google<{ properties: { title: string }; sheets: { properties: { title: string } }[] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=properties.title,sheets.properties.title`,
  );
  const tabName = tab && meta.sheets.some((s) => s.properties.title === tab) ? tab : meta.sheets[0]?.properties.title;
  if (!tabName) throw new Error("The spreadsheet has no tabs");

  const values = await google<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(`'${tabName}'`)}?valueRenderOption=FORMATTED_VALUE`,
  );

  let modifiedAt: string | null = null;
  try {
    const file = await google<{ modifiedTime?: string }>(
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
export async function writeGoogleCell(sheetId: string, tab: string, row: number, col: number, value: string) {
  const range = `'${tab}'!${columnLetter(col)}${row + 1}`;
  await google(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    { method: "PUT", body: { range, values: [[value]] } },
  );
}

/** Checks the service account can open the sheet, and whether it can edit it. */
export async function checkSheetAccess(sheetId: string): Promise<{ title: string; canEdit: boolean; tabs: string[] }> {
  const meta = await google<{ properties: { title: string }; sheets: { properties: { title: string } }[] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=properties.title,sheets.properties.title`,
  );
  let canEdit = false;
  try {
    const file = await google<{ capabilities?: { canEdit?: boolean } }>(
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
export async function watchSheet(sheetId: string, channelId: string, token: string) {
  const address = `${process.env.APP_URL}/api/webhooks/google-drive`;
  const expiration = Date.now() + 24 * 60 * 60 * 1000;
  return google<{ id: string; resourceId: string; expiration?: string }>(
    `https://www.googleapis.com/drive/v3/files/${sheetId}/watch?supportsAllDrives=true`,
    { method: "POST", body: { id: channelId, type: "web_hook", address, token, expiration } },
  );
}

export async function stopWatch(channelId: string, resourceId: string) {
  try {
    await google(`https://www.googleapis.com/drive/v3/channels/stop`, { method: "POST", body: { id: channelId, resourceId } });
  } catch {
    // Already expired or stopped.
  }
}
