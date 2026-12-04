-- CreateTable
CREATE TABLE "quick_links" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "logoUrl" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quick_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quick_links_order_idx" ON "quick_links"("order");

-- Seed with the tiles that were previously hardcoded in lib/quickLinks.ts,
-- so switching the header's Quick Links menu over to the database loses no
-- data — same logo files already in public/quick-links, same order.
INSERT INTO "quick_links" ("id", "name", "url", "logoUrl", "order", "updatedAt") VALUES
('quicklink-seed-ffl-training-camp', 'FFL Training Camp', 'https://trainingcamp.ffl.uppatop.com/login', '/quick-links/ffl-training-camp.png', 0, CURRENT_TIMESTAMP),
('quicklink-seed-ffl-gateway', 'Gateway', 'https://ww3.familyfirstlife.com', '/quick-links/ffl-gateway.png', 1, CURRENT_TIMESTAMP),
('quicklink-seed-nlc', 'NLC', 'https://nlc.chims.uppatop.com/login', '/quick-links/nlc.jpg', 2, CURRENT_TIMESTAMP),
('quicklink-seed-surelc', 'SureLC', 'https://accounts.surancebay.com/oauth/authorize?redirect_uri=https:%2F%2Fsurelc.surancebay.com%2Fproducer%2Foauth%3FreturnUrl%3D%252Fprofile%252Fcontact-info%253FgaId%253D689&gaId=689&client_id=surecrmweb&response_type=code', '/quick-links/surelc.jpg', 3, CURRENT_TIMESTAMP),
('quicklink-seed-hcms', 'HCMS', 'https://hcms.chims.uppatop.com/login', '/quick-links/hcms.jpg', 4, CURRENT_TIMESTAMP);
