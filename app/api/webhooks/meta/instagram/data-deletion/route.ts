import { createDataDeletionHandler } from "@/lib/socials/metaWebhooks";

export const dynamic = "force-dynamic";

// Paste this route's full URL into the Meta App Dashboard under the
// Instagram product's "Data Deletion Request Callback URL" field.
export const POST = createDataDeletionHandler(
  "INSTAGRAM",
  "META_APP_SECRET",
  "/api/webhooks/meta/instagram/data-deletion/status",
);
