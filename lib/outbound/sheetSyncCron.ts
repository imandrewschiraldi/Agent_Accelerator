import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { syncAgentSheet } from "@/lib/outbound/sheetSync";
import { runLiveSheetEnrollment } from "@/lib/outbound/enrollment";
import { registerDriveWatch, stopDriveWatch } from "@/lib/outbound/googleSheets";

const RENEW_WITHIN_MS = 24 * 60 * 60 * 1000;

/** Runs on a short recurring cron (see app/api/cron/outbound-sync) as the
 *  fallback poll for every agent with a sheet connected — the Drive push
 *  webhook (app/api/webhooks/google-drive) is the fast path when its
 *  channel is live, but a channel can lapse (expired, never registered
 *  yet, Drive API hiccup), so this tick re-syncs everyone on its own
 *  schedule regardless of whether the webhook has been firing. Also
 *  renews any watch channel expiring within RENEW_WITHIN_MS, and does the
 *  live-sheet auto-enrollment pass right after each agent's sync. */
export async function runOutboundSheetSyncCron(): Promise<{
  agentsSynced: number;
  channelsRenewed: number;
}> {
  const settingsList = await db.outboundAgentSettings.findMany({
    where: { sheetId: { not: null }, sheetTab: { not: null } },
  });

  let agentsSynced = 0;
  let channelsRenewed = 0;

  for (const settings of settingsList) {
    await syncAgentSheet(settings.userId, "cron");
    await runLiveSheetEnrollment(settings.userId);
    agentsSynced++;

    const needsRenewal =
      !settings.driveChannelExpiresAt || settings.driveChannelExpiresAt.getTime() - Date.now() < RENEW_WITHIN_MS;
    if (needsRenewal && settings.sheetId) {
      try {
        const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
        const token = randomBytes(24).toString("hex");
        const channel = await registerDriveWatch(settings.sheetId, `${baseUrl}/api/webhooks/google-drive`, token);

        if (settings.driveChannelId && settings.driveResourceId) {
          await stopDriveWatch(settings.driveChannelId, settings.driveResourceId).catch(() => {});
        }

        await db.outboundAgentSettings.update({
          where: { id: settings.id },
          data: {
            driveChannelId: channel.channelId,
            driveResourceId: channel.resourceId,
            driveChannelExpiresAt: channel.expiresAt,
            driveChannelToken: token,
          },
        });
        channelsRenewed++;
      } catch {
        // Not fatal — the next cron tick's own poll is the fallback; a
        // channel that never renews just means staying on the 15-minute
        // poll instead of the instant webhook.
      }
    }
  }

  return { agentsSynced, channelsRenewed };
}
