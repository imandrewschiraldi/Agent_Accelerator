import { google } from "googleapis";
import { getOutboundSecret } from "@/lib/outbound/secrets";

type ServiceAccountCreds = { client_email: string; private_key: string };

/** Agency-wide (see file header convention throughout Outbound Suite: null
 *  agentUserId = global) — stored as a JSON blob under the
 *  "google_service_account" key via the Integrations page, falling back
 *  to GOOGLE_SERVICE_ACCOUNT_EMAIL/GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY env
 *  vars for a deploy that hasn't gone through that page yet. */
async function getServiceAccountCreds(): Promise<ServiceAccountCreds | null> {
  const stored = await getOutboundSecret("google_service_account", null);
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (parsed.client_email && parsed.private_key) return parsed;
    } catch {
      // Falls through to env — a corrupt stored blob shouldn't be worse
      // than having none at all.
    }
  }
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  // Env vars can't hold a real newline — the private key's PEM form needs
  // its \n escapes turned back into real ones.
  const key = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (email && key) return { client_email: email, private_key: key };
  return null;
}

async function getAuthClient() {
  const creds = await getServiceAccountCreds();
  if (!creds) return null;
  return new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: [
      "https://www.googleapis.com/auth/spreadsheets",
      "https://www.googleapis.com/auth/drive.readonly",
    ],
  });
}

export type SheetRow = {
  /** 1-indexed sheet row number (header is row 1) — used to write a cell
   *  edit back to the exact right place. */
  rowNumber: number;
  /** header -> cell value, exactly as the sheet has it (no trimming/
   *  coercion) — Manage's column-mapping UI and the contact-sync code
   *  both read this raw. */
  values: Record<string, string>;
};

export type SheetSnapshot = {
  headers: string[];
  rows: SheetRow[];
};

function colLetter(index: number): string {
  // 0-indexed column -> "A", "B", ..., "Z", "AA", ... — Sheets' own A1
  // notation, needed for the single-cell write-back range below.
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/** Service-not-configured and sheet-not-shared-with-the-service-account
 *  are the two expected failure modes here — both surfaced as a thrown
 *  Error with a message a sync-run's own `error` column can show the
 *  agent directly, rather than a raw Google API error. */
export async function readSheet(
  sheetId: string,
  tabName: string,
): Promise<SheetSnapshot> {
  const auth = await getAuthClient();
  if (!auth) {
    throw new Error(
      "Google Sheets isn't connected yet — add the service account on the Integrations page.",
    );
  }
  const sheets = google.sheets({ version: "v4", auth });
  let res;
  try {
    res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId,
      range: tabName,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Couldn't read the sheet — make sure it's shared with the service account email (Viewer is enough to sync): ${message}`,
    );
  }

  const values = res.data.values ?? [];
  if (values.length === 0) return { headers: [], rows: [] };
  const headers = values[0].map((h) => String(h ?? "").trim());
  const rows: SheetRow[] = values.slice(1).map((row, i) => {
    const record: Record<string, string> = {};
    headers.forEach((header, col) => {
      record[header] = String(row[col] ?? "");
    });
    return { rowNumber: i + 2, values: record };
  });
  return { headers, rows };
}

/** Writes one cell back — the Outbound Leads grid's double-click-to-edit
 *  feature. `column` is the header text, looked up against a fresh read
 *  of row 1 rather than a cached index, since the sheet's own column
 *  order can change between an agent's edits and this write. */
export async function writeSheetCell(
  sheetId: string,
  tabName: string,
  rowNumber: number,
  column: string,
  value: string,
): Promise<void> {
  const auth = await getAuthClient();
  if (!auth) {
    throw new Error("Google Sheets isn't connected yet.");
  }
  const sheets = google.sheets({ version: "v4", auth });
  const headerRes = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `${tabName}!1:1`,
  });
  const headers = (headerRes.data.values?.[0] ?? []).map((h) => String(h ?? "").trim());
  const colIndex = headers.indexOf(column);
  if (colIndex === -1) {
    throw new Error(`Column "${column}" not found in the sheet's header row.`);
  }
  await sheets.spreadsheets.values.update({
    spreadsheetId: sheetId,
    range: `${tabName}!${colLetter(colIndex)}${rowNumber}`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[value]] },
  });
}

export type DriveWatchChannel = {
  channelId: string;
  resourceId: string;
  expiresAt: Date;
};

/** Registers a Drive push-notification channel for this sheet's file —
 *  Drive calls `webhookUrl` (no payload beyond headers; the caller re-
 *  reads the sheet on any ping) whenever the file changes. Channels
 *  expire (Drive's own max is ~24h for this resource type) — the import
 *  cron renews daily per the spec, not this function's job to schedule. */
export async function registerDriveWatch(
  sheetId: string,
  webhookUrl: string,
  channelToken: string,
): Promise<DriveWatchChannel> {
  const auth = await getAuthClient();
  if (!auth) {
    throw new Error("Google Sheets isn't connected yet.");
  }
  const drive = google.drive({ version: "v3", auth });
  const channelId = `outbound-${sheetId}-${Date.now()}`;
  const res = await drive.files.watch({
    fileId: sheetId,
    requestBody: {
      id: channelId,
      type: "web_hook",
      address: webhookUrl,
      token: channelToken,
    },
  });
  if (!res.data.resourceId || !res.data.expiration) {
    throw new Error("Drive didn't return a resourceId/expiration for the watch channel.");
  }
  return {
    channelId,
    resourceId: res.data.resourceId,
    expiresAt: new Date(Number(res.data.expiration)),
  };
}

export async function stopDriveWatch(
  channelId: string,
  resourceId: string,
): Promise<void> {
  const auth = await getAuthClient();
  if (!auth) return;
  const drive = google.drive({ version: "v3", auth });
  await drive.channels.stop({ requestBody: { id: channelId, resourceId } });
}
