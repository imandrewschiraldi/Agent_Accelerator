import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

export async function GET(request: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const status = searchParams.get("status"); // "available" | "used" | null (all)
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const where = {
    ...(q ? { text: { contains: q, mode: "insensitive" as const } } : {}),
    ...(status === "available" ? { usedAt: null } : status === "used" ? { usedAt: { not: null } } : {}),
  };

  const [total, available, items] = await Promise.all([
    db.quoteBankItem.count(),
    db.quoteBankItem.count({ where: { usedAt: null } }),
    db.quoteBankItem.findMany({
      where,
      orderBy: { sequence: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  const matching = q || status ? await db.quoteBankItem.count({ where }) : total;

  return NextResponse.json({
    items,
    page,
    pageSize: PAGE_SIZE,
    matching,
    total,
    available,
    used: total - available,
  });
}
