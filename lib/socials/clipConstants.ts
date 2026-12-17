// Same limits as Training's own video upload (lib/training.ts) — a source
// video an agent uploads for AI clipping isn't bounded by any platform
// ceiling, just comfortably above a normal long-form recording.
export const CLIP_SOURCE_VIDEO_MAX_BYTES = 3 * 1024 * 1024 * 1024;
export const CLIP_SOURCE_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"] as const;
