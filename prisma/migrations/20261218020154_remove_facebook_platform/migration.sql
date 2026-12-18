-- Facebook dropped as a supported Socials Suite platform (Meta's Graph API
-- has not allowed posting to a personal profile via API since ~2018, and
-- there is no appetite here for a Page-based presence instead) — any
-- already-connected Facebook account (and its cascaded post targets/
-- analytics) is deleted before the enum value it depends on is removed,
-- so the column type cast below never hits a value it can't represent.
DELETE FROM "social_accounts" WHERE "platform" = 'FACEBOOK';

-- AlterEnum
BEGIN;
CREATE TYPE "SocialPlatform_new" AS ENUM ('INSTAGRAM', 'THREADS', 'LINKEDIN', 'X', 'TIKTOK');
ALTER TABLE "social_accounts" ALTER COLUMN "platform" TYPE "SocialPlatform_new" USING ("platform"::text::"SocialPlatform_new");
ALTER TYPE "SocialPlatform" RENAME TO "SocialPlatform_old";
ALTER TYPE "SocialPlatform_new" RENAME TO "SocialPlatform";
DROP TYPE "public"."SocialPlatform_old";
COMMIT;
