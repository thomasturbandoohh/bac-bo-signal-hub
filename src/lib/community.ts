/**
 * Comunidade: the members' group chat. Pure rules (unit-tested): message limits, the link
 * filter, the anti-spam check and the saved feed's shape. The server enforces them.
 */

/** Longest message accepted. */
export const COMMUNITY_MAX_TEXT = 500;
/** Messages kept in the saved feed (older ones roll off). */
export const COMMUNITY_KEEP = 200;
/** Anti-spam: at most this many messages per member per minute… */
export const COMMUNITY_PER_MINUTE = 5;
/** …and at least this long between two messages. */
export const COMMUNITY_MIN_GAP_MS = 3_000;
/** How long an admin's mute lasts. */
export const COMMUNITY_MUTE_HOURS = 24;

export type CommunityBadge = "admin" | "pro" | null;

export interface CommunityImage {
  url: string;
  /** Path inside the media bucket, so a deleted message also deletes its photo. */
  path: string;
  w: number;
  h: number;
}

export interface CommunityMessage {
  id: string;
  userId: string;
  name: string;
  badge: CommunityBadge;
  /** May be empty when the message is only a photo. */
  text: string;
  image?: CommunityImage | null;
  at: number;
}

/** Largest photo accepted after the app compresses it (bytes). */
export const COMMUNITY_MAX_IMAGE_BYTES = 1_500_000;
/** Longest side of a photo after compression (px). */
export const COMMUNITY_IMAGE_SIDE = 1280;

/** Image type from its first bytes (JPEG, PNG or WebP only), or null. */
export function imageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

function parseImage(raw: unknown): CommunityImage | null {
  if (!raw || typeof raw !== "object") return null;
  const i = raw as CommunityImage;
  return typeof i.url === "string" &&
    typeof i.path === "string" &&
    typeof i.w === "number" &&
    typeof i.h === "number"
    ? { url: i.url, path: i.path, w: i.w, h: i.h }
    : null;
}

export interface CommunityFeed {
  messages: CommunityMessage[];
  /** userId → time (ms) the mute ends. */
  mutes: Record<string, number>;
}

export const EMPTY_FEED: CommunityFeed = { messages: [], mutes: {} };

const LINK =
  /(https?:\/\/|www\.|t\.me\/|wa\.me\/|\b[a-z0-9-]+\.(com|net|org|io|me|ao|br|pt|co|link|xyz|bet|site|app|online|store|top|vip|info|biz|gg|ly)\b)/i;

/** True when the text carries a link or a domain (links are not allowed, against spam and scams). */
export function hasLink(text: string): boolean {
  return LINK.test(text);
}

/** Trims and tidies a message: no leading/trailing space, at most two blank lines in a row. */
export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, COMMUNITY_MAX_TEXT);
}

/** Name shown in the feed: the profile name, short, never the e-mail. */
export function displayName(name: string | null | undefined): string {
  const n = (name ?? "").replace(/\s+/g, " ").trim();
  if (!n || n.includes("@")) return "Membro";
  return n.length > 24 ? `${n.slice(0, 23)}…` : n;
}

export function badgeFor(plan: string | null | undefined, isAdmin: boolean): CommunityBadge {
  if (isAdmin) return "admin";
  return plan === "pro" ? "pro" : null;
}

/** Why a member can't post right now, or null when they can. */
export function postBlock(
  feed: CommunityFeed,
  userId: string,
  now: number,
): { reason: "muted" | "too_fast" | "per_minute"; until: number } | null {
  const mutedUntil = feed.mutes[userId] ?? 0;
  if (mutedUntil > now) return { reason: "muted", until: mutedUntil };
  const mine = feed.messages.filter((m) => m.userId === userId && m.at > now - 60_000);
  const last = mine.at(-1);
  if (last && now - last.at < COMMUNITY_MIN_GAP_MS) {
    return { reason: "too_fast", until: last.at + COMMUNITY_MIN_GAP_MS };
  }
  if (mine.length >= COMMUNITY_PER_MINUTE) {
    return { reason: "per_minute", until: mine[0]!.at + 60_000 };
  }
  return null;
}

/** Adds a message and keeps only the newest COMMUNITY_KEEP; also drops mutes that ended. */
export function appendMessage(
  feed: CommunityFeed,
  message: CommunityMessage,
  now: number,
): CommunityFeed {
  const mutes = Object.fromEntries(Object.entries(feed.mutes).filter(([, until]) => until > now));
  return { messages: [...feed.messages, message].slice(-COMMUNITY_KEEP), mutes };
}

export function removeMessage(feed: CommunityFeed, id: string): CommunityFeed {
  return { ...feed, messages: feed.messages.filter((m) => m.id !== id) };
}

export function muteMember(feed: CommunityFeed, userId: string, now: number): CommunityFeed {
  return { ...feed, mutes: { ...feed.mutes, [userId]: now + COMMUNITY_MUTE_HOURS * 3_600_000 } };
}

/** Reads a saved feed defensively: anything malformed is dropped. */
export function parseFeed(raw: unknown): CommunityFeed {
  if (!raw || typeof raw !== "object") return { messages: [], mutes: {} };
  const r = raw as { messages?: unknown; mutes?: unknown };
  const messages = Array.isArray(r.messages)
    ? r.messages.filter(
        (m): m is CommunityMessage =>
          !!m &&
          typeof m === "object" &&
          typeof (m as CommunityMessage).id === "string" &&
          typeof (m as CommunityMessage).userId === "string" &&
          typeof (m as CommunityMessage).name === "string" &&
          typeof (m as CommunityMessage).text === "string" &&
          typeof (m as CommunityMessage).at === "number",
      )
    : [];
  const mutes: Record<string, number> = {};
  if (r.mutes && typeof r.mutes === "object") {
    for (const [k, v] of Object.entries(r.mutes as Record<string, unknown>)) {
      if (typeof v === "number") mutes[k] = v;
    }
  }
  return {
    messages: messages
      .map((m) => ({
        ...m,
        badge: m.badge === "admin" || m.badge === "pro" ? m.badge : null,
        image: parseImage(m.image),
      }))
      .filter((m) => m.text.length > 0 || m.image)
      .slice(-COMMUNITY_KEEP),
    mutes,
  };
}
