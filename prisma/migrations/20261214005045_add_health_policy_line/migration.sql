-- AlterEnum
ALTER TYPE "PolicyLine" ADD VALUE 'HEALTH';

-- AlterTable
-- hallOfFameAgencyTargetAP's old value (Agency, all-lines downline
-- production) has no sensible mapping onto the new Health track, so this
-- is a clean drop+add rather than a rename — every environment picks up
-- the new $1,000,000 Health target fresh, confirmed with the agency the
-- same way the existing Personal/Annuity targets were.
ALTER TABLE "agency_settings" DROP COLUMN "hallOfFameAgencyTargetAP",
ADD COLUMN     "hallOfFameHealthTargetAP" DECIMAL(12,2) NOT NULL DEFAULT 1000000;
