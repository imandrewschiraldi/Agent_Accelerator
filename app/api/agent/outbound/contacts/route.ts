import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { ContactSentiment, type Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const agentId = auth.session.user.id;

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  const sentiment = searchParams.get("sentiment");
  const listId = searchParams.get("listId");
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const pageSize = 50;

  const where: Prisma.ContactWhereInput = {
    agentId,
    ...(q
      ? {
          OR: [
            { firstName: { contains: q, mode: "insensitive" } },
            { lastName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phones: { some: { phoneE164: { contains: q } } } },
          ],
        }
      : {}),
    ...(sentiment && sentiment in ContactSentiment
      ? { sentimentTag: sentiment as ContactSentiment }
      : {}),
    ...(listId ? { listId } : {}),
  };

  const [contacts, total] = await Promise.all([
    db.contact.findMany({
      where,
      include: { phones: { orderBy: { priority: "asc" } }, list: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    db.contact.count({ where }),
  ]);

  return NextResponse.json({ contacts, total, page, pageSize });
}
