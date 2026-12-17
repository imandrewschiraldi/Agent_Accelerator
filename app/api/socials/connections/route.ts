import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { disconnectSocialAccount, listSocialAccounts } from "@/lib/socials/accounts";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const accounts = await listSocialAccounts(guard.session.user.id);
  return NextResponse.json({ accounts });
}

export async function DELETE(request: Request) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const { accountId } = (await request.json()) as { accountId?: string };
  if (!accountId) return NextResponse.json({ error: "Missing accountId." }, { status: 400 });
  await disconnectSocialAccount(guard.session.user.id, accountId);
  return NextResponse.json({ ok: true });
}
