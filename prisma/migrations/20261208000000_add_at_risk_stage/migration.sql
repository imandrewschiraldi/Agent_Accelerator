-- Adds an "At Risk" Book of Business stage right after "Issued" — a
-- missed-draft/early-lapse-notice warning column, distinct from the
-- existing protected "Chargeback" stage (a confirmed outcome). Looks up
-- "Issued" by its systemKey rather than its display name, since an admin
-- can rename a systemKey stage's label without changing the key itself —
-- this keeps the insert correct even if "Issued" has been relabeled.
-- Every CLIENT-phase stage already positioned after Issued is shifted one
-- order slot to make room, so the new column lands exactly where it
-- should relative to whatever stages/renames/reordering admins have
-- already made, not just the original seed order.
DO $$
DECLARE
  issued_order INTEGER;
BEGIN
  SELECT "order" INTO issued_order
  FROM "pipeline_stages"
  WHERE phase = 'CLIENT' AND "systemKey" = 'ISSUED'
  LIMIT 1;

  IF issued_order IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "pipeline_stages"
    WHERE phase = 'CLIENT' AND name = 'At Risk' AND "systemKey" IS NULL
  ) THEN
    UPDATE "pipeline_stages"
    SET "order" = "order" + 1
    WHERE phase = 'CLIENT' AND "order" > issued_order;

    INSERT INTO "pipeline_stages"
      (id, phase, name, "order", "colorToken", "systemKey", "isLostStage", "createdAt", "updatedAt")
    VALUES
      ('stage-seed-at-risk', 'CLIENT', 'At Risk', issued_order + 1, 'gold', NULL, false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
  END IF;
END $$;
