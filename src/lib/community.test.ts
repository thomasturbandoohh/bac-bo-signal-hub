import { describe, expect, it } from "vitest";
import {
  appendMessage,
  cleanText,
  COMMUNITY_KEEP,
  COMMUNITY_MIN_GAP_MS,
  COMMUNITY_PER_MINUTE,
  displayName,
  EMPTY_FEED,
  hasLink,
  imageType,
  muteMember,
  parseFeed,
  postBlock,
  removeMessage,
  type CommunityMessage,
} from "./community";

const msg = (over: Partial<CommunityMessage> = {}): CommunityMessage => ({
  id: Math.random().toString(36),
  userId: "u1",
  name: "Ana",
  badge: null,
  text: "olá",
  at: 0,
  ...over,
});

describe("community rules", () => {
  it("blocks links and domains but not normal text or emojis", () => {
    expect(hasLink("entra em https://x.com")).toBe(true);
    expect(hasLink("site.bet")).toBe(true);
    expect(hasLink("t.me/grupo")).toBe(true);
    expect(hasLink("bora 🔥 banker 3 vezes. boa sorte")).toBe(false);
  });

  it("cleans text and never shows an e-mail as a name", () => {
    expect(cleanText("  oi\n\n\n\nok  ")).toBe("oi\n\nok");
    expect(displayName("joao@mail.com")).toBe("Membro");
    expect(displayName("")).toBe("Membro");
    expect(displayName("  Carlos   Silva ")).toBe("Carlos Silva");
  });

  it("limits speed and messages per minute, and honours mutes", () => {
    const now = 100_000;
    const fast = { ...EMPTY_FEED, messages: [msg({ at: now - 1000 })] };
    expect(postBlock(fast, "u1", now)?.reason).toBe("too_fast");
    expect(postBlock(fast, "u2", now)).toBeNull();
    const many = {
      ...EMPTY_FEED,
      messages: Array.from({ length: COMMUNITY_PER_MINUTE }, (_, i) =>
        msg({ at: now - 50_000 + i * 1000 }),
      ),
    };
    expect(postBlock(many, "u1", now)?.reason).toBe("per_minute");
    expect(postBlock(many, "u1", now + 60_000)).toBeNull();
    expect(postBlock(muteMember(EMPTY_FEED, "u1", now), "u1", now + 1000)?.reason).toBe("muted");
    expect(COMMUNITY_MIN_GAP_MS).toBeGreaterThan(0);
  });

  it("keeps only the newest messages and removes on delete", () => {
    let feed = EMPTY_FEED;
    for (let i = 0; i < COMMUNITY_KEEP + 5; i++)
      feed = appendMessage(feed, msg({ id: `m${i}`, at: i }), i);
    expect(feed.messages).toHaveLength(COMMUNITY_KEEP);
    expect(feed.messages[0]!.id).toBe("m5");
    expect(removeMessage(feed, "m5").messages[0]!.id).toBe("m6");
  });

  it("reads saved feeds defensively, photos included", () => {
    const feed = parseFeed({
      messages: [
        msg({ id: "a", text: "", image: { url: "u", path: "p", w: 10, h: 10 } }),
        msg({ id: "b", text: "" }),
        { bad: true },
      ],
      mutes: { u1: 5, u2: "x" },
    });
    expect(feed.messages.map((m) => m.id)).toEqual(["a"]);
    expect(feed.mutes).toEqual({ u1: 5 });
    expect(parseFeed("lixo")).toEqual({ messages: [], mutes: {} });
  });

  it("recognises photo types by their bytes", () => {
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(imageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png");
    expect(imageType(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
  });
});
