import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { TrainingPanel } from "@/components/admin/TrainingPanel";
import { PageHeading } from "@/components/portal/PageHeading";

export const dynamic = "force-dynamic";

export default async function AdminTrainingPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  const modules = await db.trainingModule.findMany({
    orderBy: { order: "asc" },
    include: {
      chapters: {
        orderBy: { order: "asc" },
        include: {
          lessons: {
            orderBy: { order: "asc" },
            include: {
              images: { orderBy: { order: "asc" } },
              videos: { orderBy: { order: "asc" } },
            },
          },
        },
      },
    },
  });

  return (
    <div>
      <PageHeading slug="training" alt="Training" />
      <TrainingPanel
        initialModules={modules.map((m) => ({
          ...m,
          createdAt: m.createdAt.toISOString(),
          updatedAt: m.updatedAt.toISOString(),
          chapters: m.chapters.map((c) => ({
            ...c,
            createdAt: c.createdAt.toISOString(),
            updatedAt: c.updatedAt.toISOString(),
            lessons: c.lessons.map((l) => ({
              ...l,
              createdAt: l.createdAt.toISOString(),
              updatedAt: l.updatedAt.toISOString(),
            })),
          })),
        }))}
      />
    </div>
  );
}
