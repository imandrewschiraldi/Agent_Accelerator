import type { SocialPlatform } from "@prisma/client";

export type PublishInput = {
  accessToken: string;
  externalId: string;
  content: string;
  mediaUrls: string[];
};

export type PublishResult = { externalPostId: string; externalPostUrl?: string };

async function parseJsonOrThrow(res: Response, context: string): Promise<Record<string, unknown>> {
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !data) {
    const message =
      data && typeof data.error === "object" && data.error && "message" in data.error
        ? String((data.error as { message?: unknown }).message)
        : res.statusText;
    throw new Error(`${context}: ${message}`);
  }
  return data;
}

function isVideoUrl(url: string): boolean {
  return /\.(mp4|mov|m4v|webm)(\?|$)/i.test(url);
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/** Instagram/Threads both publish in two steps — create a media
 * "container" from a URL, then poll it until the platform has actually
 * fetched and processed that URL (FINISHED), then publish the container.
 * A container that errors out comes back as status_code ERROR, not a
 * thrown fetch error, so that has to be checked explicitly too. */
async function createAndPublishContainer(params: {
  graphHost: string;
  apiVersion: string;
  publishField: "media_publish" | "threads_publish";
  userId: string;
  accessToken: string;
  createBody: Record<string, string>;
}): Promise<string> {
  const createUrl = new URL(`${params.graphHost}/${params.apiVersion}/${params.userId}/media`);
  for (const [key, value] of Object.entries({ ...params.createBody, access_token: params.accessToken })) {
    createUrl.searchParams.set(key, value);
  }
  const createRes = await fetch(createUrl, { method: "POST" });
  const created = await parseJsonOrThrow(createRes, "Couldn't start the media upload");
  const containerId = String(created.id);

  for (let attempt = 0; attempt < 20; attempt++) {
    const statusUrl = new URL(`${params.graphHost}/${params.apiVersion}/${containerId}`);
    statusUrl.searchParams.set("fields", "status_code");
    statusUrl.searchParams.set("access_token", params.accessToken);
    const statusRes = await fetch(statusUrl);
    const status = await parseJsonOrThrow(statusRes, "Couldn't check media processing status");
    if (status.status_code === "FINISHED") break;
    if (status.status_code === "ERROR") throw new Error("The platform failed to process this media.");
    await sleep(3000);
  }

  const publishUrl = new URL(`${params.graphHost}/${params.apiVersion}/${params.userId}/${params.publishField}`);
  publishUrl.searchParams.set("creation_id", containerId);
  publishUrl.searchParams.set("access_token", params.accessToken);
  const publishRes = await fetch(publishUrl, { method: "POST" });
  const published = await parseJsonOrThrow(publishRes, "Couldn't publish this media");
  return String(published.id);
}

async function publishInstagram(input: PublishInput): Promise<PublishResult> {
  const mediaUrl = input.mediaUrls[0];
  if (!mediaUrl) throw new Error("Instagram requires at least one photo or video — text-only posts aren't supported by its API.");
  const createBody: Record<string, string> = isVideoUrl(mediaUrl)
    ? { media_type: "REELS", video_url: mediaUrl, caption: input.content }
    : { image_url: mediaUrl, caption: input.content };
  const id = await createAndPublishContainer({
    graphHost: "https://graph.instagram.com",
    apiVersion: "v21.0",
    publishField: "media_publish",
    userId: input.externalId,
    accessToken: input.accessToken,
    createBody,
  });
  return { externalPostId: id };
}

async function publishThreads(input: PublishInput): Promise<PublishResult> {
  const mediaUrl = input.mediaUrls[0];
  const createBody: Record<string, string> = mediaUrl
    ? isVideoUrl(mediaUrl)
      ? { media_type: "VIDEO", video_url: mediaUrl, text: input.content }
      : { media_type: "IMAGE", image_url: mediaUrl, text: input.content }
    : { media_type: "TEXT", text: input.content };
  const id = await createAndPublishContainer({
    graphHost: "https://graph.threads.net",
    apiVersion: "v1.0",
    publishField: "threads_publish",
    userId: input.externalId,
    accessToken: input.accessToken,
    createBody,
  });
  return { externalPostId: id };
}

async function publishFacebook(input: PublishInput): Promise<PublishResult> {
  const mediaUrl = input.mediaUrls[0];
  const base = `https://graph.facebook.com/v21.0/${input.externalId}`;
  if (mediaUrl && isVideoUrl(mediaUrl)) {
    const res = await fetch(base + "/videos", {
      method: "POST",
      body: new URLSearchParams({ file_url: mediaUrl, description: input.content, access_token: input.accessToken }),
    });
    const data = await parseJsonOrThrow(res, "Couldn't post this video to Facebook");
    return { externalPostId: String(data.id) };
  }
  if (mediaUrl) {
    const res = await fetch(base + "/photos", {
      method: "POST",
      body: new URLSearchParams({ url: mediaUrl, caption: input.content, access_token: input.accessToken }),
    });
    const data = await parseJsonOrThrow(res, "Couldn't post this photo to Facebook");
    return { externalPostId: String(data.id) };
  }
  const res = await fetch(base + "/feed", {
    method: "POST",
    body: new URLSearchParams({ message: input.content, access_token: input.accessToken }),
  });
  const data = await parseJsonOrThrow(res, "Couldn't post to Facebook");
  return { externalPostId: String(data.id) };
}

async function publishLinkedIn(input: PublishInput): Promise<PublishResult> {
  if (input.mediaUrls.length > 0) {
    // LinkedIn's media upload is a separate multi-step Assets API
    // (register upload, PUT the binary, then reference the asset in the
    // post) — not implemented in this first pass; text-only for now.
    throw new Error("Posting media to LinkedIn isn't supported yet — only text posts.");
  }
  const author = `urn:li:person:${input.externalId}`;
  const res = await fetch("https://api.linkedin.com/v2/ugcPosts", {
    method: "POST",
    headers: {
      authorization: `Bearer ${input.accessToken}`,
      "content-type": "application/json",
      "x-restli-protocol-version": "2.0.0",
    },
    body: JSON.stringify({
      author,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": {
          shareCommentary: { text: input.content },
          shareMediaCategory: "NONE",
        },
      },
      visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
    }),
  });
  const data = await parseJsonOrThrow(res, "Couldn't post to LinkedIn");
  return { externalPostId: String(data.id) };
}

async function publishX(input: PublishInput): Promise<PublishResult> {
  if (input.mediaUrls.length > 0) {
    // X's media upload is a separate v1.1 chunked-upload endpoint,
    // distinct from the v2 posting API used here — not implemented in
    // this first pass; text-only for now.
    throw new Error("Posting media to X isn't supported yet — only text posts.");
  }
  const res = await fetch("https://api.twitter.com/2/tweets", {
    method: "POST",
    headers: { authorization: `Bearer ${input.accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ text: input.content }),
  });
  const data = await parseJsonOrThrow(res, "Couldn't post to X");
  const tweet = data.data as { id: string };
  return { externalPostId: tweet.id };
}

async function publishTikTok(input: PublishInput): Promise<PublishResult> {
  const mediaUrl = input.mediaUrls[0];
  if (!mediaUrl || !isVideoUrl(mediaUrl)) throw new Error("TikTok requires a video.");
  // Direct publish — this call succeeds only once this app's TikTok
  // Content Posting API access has cleared TikTok's own audit; until
  // then, TikTok's API itself rejects it with a clear scope/permission
  // error (not something this code needs a separate code path for).
  const res = await fetch("https://open.tiktokapis.com/v2/post/publish/video/init/", {
    method: "POST",
    headers: { authorization: `Bearer ${input.accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      post_info: { title: input.content, privacy_level: "PUBLIC_TO_EVERYONE" },
      source_info: { source: "PULL_FROM_URL", video_url: mediaUrl },
    }),
  });
  const data = await parseJsonOrThrow(res, "Couldn't post to TikTok");
  const publishId = (data.data as { publish_id?: string } | undefined)?.publish_id;
  if (!publishId) throw new Error("TikTok didn't return a publish id.");
  return { externalPostId: publishId };
}

const PUBLISHERS: Record<SocialPlatform, (input: PublishInput) => Promise<PublishResult>> = {
  INSTAGRAM: publishInstagram,
  FACEBOOK: publishFacebook,
  THREADS: publishThreads,
  LINKEDIN: publishLinkedIn,
  X: publishX,
  TIKTOK: publishTikTok,
};

export async function publishToPlatform(platform: SocialPlatform, input: PublishInput): Promise<PublishResult> {
  return PUBLISHERS[platform](input);
}
