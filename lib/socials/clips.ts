import { db } from "@/lib/db";

export async function createClip(userId: string, title: string, sourceVideoUrl: string) {
  return db.clip.create({
    data: { userId, title, sourceVideoUrl, status: "QUEUED" },
  });
}

export async function listClips(userId: string) {
  return db.clip.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { segments: true },
  });
}

export async function deleteClip(userId: string, clipId: string) {
  await db.clip.deleteMany({ where: { id: clipId, userId } });
}
