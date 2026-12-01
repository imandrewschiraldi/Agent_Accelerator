import { Resend } from "resend";

// Lazily constructed, not a module-level `new Resend(...)` — the Resend
// constructor throws synchronously when the key is missing, which used to
// crash Next's build-time page-data collection (and would crash any cold
// start) for every route that merely imports this file, even ones that
// never actually send an email, in any environment without
// RESEND_API_KEY set (a local/dev checkout, a preview deploy without the
// secret configured, etc.) — not just the one invite-email route that
// needs it.
let resend: Resend | null = null;
function getResendClient(): Resend {
  if (!resend) {
    if (!process.env.RESEND_API_KEY) {
      throw new Error("RESEND_API_KEY isn't configured — can't send email.");
    }
    resend = new Resend(process.env.RESEND_API_KEY);
  }
  return resend;
}

export async function sendInviteEmail(params: { to: string; agentName: string; inviteUrl: string }) {
  const { to, agentName, inviteUrl } = params;

  // Same base URL lib/invite.ts builds the invite link itself from — email
  // clients fetch images over the open web, so this has to be an absolute,
  // publicly reachable URL, never a relative app path. Same logo the
  // invite-acceptance page (app/invite/[token]/page.tsx) shows next, so the
  // branding carries through from inbox to that page.
  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  const logoUrl = `${baseUrl}/agent-accelerator-full-logo.jpg`;

  const { error } = await getResendClient().emails.send({
    from: process.env.RESEND_FROM_EMAIL ?? "Agent Accelerator <onboarding@resend.dev>",
    to,
    subject: "You've been added to Agent Accelerator",
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto;">
        <img src="${logoUrl}" alt="Agent Accelerator" style="display: block; max-width: 240px; height: auto; margin: 0 auto 24px;" />
        <h1 style="color: #c97c4b;">Welcome, ${agentName}</h1>
        <p>You've been set up as an agent in Agent Accelerator. We're excited to have you joining Tier 1 Financial.</p>
        <p>Click below to set your password and get started.</p>
        <p style="margin: 32px 0;">
          <a href="${inviteUrl}" style="background: #c87941; color: #0a0a0a; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px;">
            Set Your Password
          </a>
        </p>
        <p style="color: #666; font-size: 13px;">This link expires in 7 days. If you weren't expecting this, you can ignore this email.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Resend failed to send invite email: ${error.message}`);
  }
}
