import { createDeauthorizeHandler } from "@/lib/socials/metaWebhooks";

export const dynamic = "force-dynamic";

// Paste this route's full URL into the Meta App Dashboard under the
// Instagram product's "Deauthorize Callback URL" field.
export const POST = createDeauthorizeHandler("INSTAGRAM", "META_APP_SECRET");
