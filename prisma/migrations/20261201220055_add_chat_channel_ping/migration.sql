-- CreateTable
CREATE TABLE "chat_channel_pings" (
    "channelId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_channel_pings_pkey" PRIMARY KEY ("channelId")
);

-- AddForeignKey
ALTER TABLE "chat_channel_pings" ADD CONSTRAINT "chat_channel_pings_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "chat_channels"("id") ON DELETE CASCADE ON UPDATE CASCADE;
