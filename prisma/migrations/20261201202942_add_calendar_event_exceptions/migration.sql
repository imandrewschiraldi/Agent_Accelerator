-- CreateTable
CREATE TABLE "calendar_event_exceptions" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "originalStartAt" TIMESTAMP(3) NOT NULL,
    "cancelled" BOOLEAN NOT NULL DEFAULT false,
    "title" TEXT,
    "description" TEXT,
    "link" TEXT,
    "phoneNumber" TEXT,
    "location" TEXT,
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "color" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calendar_event_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "calendar_event_exceptions_eventId_idx" ON "calendar_event_exceptions"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "calendar_event_exceptions_eventId_originalStartAt_key" ON "calendar_event_exceptions"("eventId", "originalStartAt");

-- AddForeignKey
ALTER TABLE "calendar_event_exceptions" ADD CONSTRAINT "calendar_event_exceptions_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "calendar_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;
