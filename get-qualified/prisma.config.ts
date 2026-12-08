import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { defineConfig } from "prisma/config";

// Prisma's own CLI (migrate deploy/dev, studio, this config file itself)
// does NOT auto-load .env the way `next dev`/`next build` do — only Next's
// own process does that. Without this, `npm run build`'s `prisma migrate
// deploy` step (and any standalone `npx prisma ...` command) silently sees
// an empty DATABASE_URL locally and fails with "Connection url is empty",
// even though the exact same .env works fine once `next build` itself
// starts. `@next/env` is what Next uses internally for this, already a
// transitive dependency of `next` itself — reusing it here instead of
// adding a separate dotenv dependency keeps the .env precedence rules
// (.env.local, .env.development, etc.) identical to the rest of the app.
loadEnvConfig(process.cwd());

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: {
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
