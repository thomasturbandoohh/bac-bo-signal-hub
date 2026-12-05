import type { getAdminClient } from "./admin-client.server";
import { parseFeed, type CommunityFeed } from "./community";

type Admin = ReturnType<typeof getAdminClient>;

/** Private bucket the platform already uses for server data; the whole feed is one file. */
const BUCKET = "app-config";
const FEED_PATH = "community/feed.json";

export async function readFeed(admin: Admin): Promise<CommunityFeed> {
  const { data } = await admin.storage.from(BUCKET).download(FEED_PATH);
  if (!data) return parseFeed(null);
  try {
    return parseFeed(JSON.parse(await data.text()));
  } catch {
    return parseFeed(null);
  }
}

async function saveFeed(admin: Admin, feed: CommunityFeed): Promise<void> {
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(FEED_PATH, new Blob([JSON.stringify(feed)], { type: "application/json" }), {
      upsert: true,
      cacheControl: "0",
    });
  if (!error) return;
  // First message ever: the bucket may not exist yet.
  await admin.storage.createBucket(BUCKET, { public: false }).catch(() => undefined);
  const retry = await admin.storage
    .from(BUCKET)
    .upload(FEED_PATH, new Blob([JSON.stringify(feed)], { type: "application/json" }), {
      upsert: true,
      cacheControl: "0",
    });
  if (retry.error) throw new Error(`storage:${retry.error.message}`);
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Read → change → save, one at a time on this server, so two messages sent together on the
 * same instance don't overwrite each other. `change` returns null to leave the feed as it is.
 */
export function updateFeed<T>(
  admin: Admin,
  change: (feed: CommunityFeed) => { feed: CommunityFeed | null; result: T },
): Promise<T> {
  const run = queue.then(async () => {
    const { feed, result } = change(await readFeed(admin));
    if (feed) await saveFeed(admin, feed);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Public bucket for the photos members share; names are random, so they can't be guessed. */
const MEDIA_BUCKET = "community-media";

export async function uploadPhoto(
  admin: Admin,
  bytes: Uint8Array,
  type: string,
): Promise<{ url: string; path: string }> {
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  const day = new Date().toISOString().slice(0, 10);
  const path = `${day}/${crypto.randomUUID()}.${ext}`;
  const put = () =>
    admin.storage.from(MEDIA_BUCKET).upload(path, bytes, {
      contentType: type,
      cacheControl: "31536000",
      upsert: false,
    });
  let { error } = await put();
  if (error) {
    // First photo ever: create the bucket, then try again.
    await admin.storage
      .createBucket(MEDIA_BUCKET, {
        public: true,
        fileSizeLimit: 2_000_000,
        allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
      })
      .catch(() => undefined);
    ({ error } = await put());
  }
  if (error) throw new Error(`storage:${error.message}`);
  const { data } = admin.storage.from(MEDIA_BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, path };
}

export async function deletePhoto(admin: Admin, path: string): Promise<void> {
  await admin.storage
    .from(MEDIA_BUCKET)
    .remove([path])
    .catch(() => undefined);
}
