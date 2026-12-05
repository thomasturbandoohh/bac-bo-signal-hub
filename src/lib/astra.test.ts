import { describe, expect, it } from "vitest";
import {
  appendMessages,
  ASTRA_DAILY_LIMIT,
  ASTRA_FREE_MESSAGES,
  ASTRA_HISTORY_KEEP,
  astraAllowance,
  astraSystemPrompt,
  astraTier,
  countMessage,
  EMPTY_USAGE,
  parseUsage,
  tableSummary,
  type AstraUsage,
} from "./astra";
import type { LiveRound } from "./live-table";

const NOW = Date.parse("2026-12-05T10:00:00Z");

const round = (outcome: "P" | "B" | "T", i: number): LiveRound => ({
  id: `r${i}`,
  settledAt: NOW - (100 - i) * 30_000,
  p: outcome === "P" ? [6, 5] : outcome === "T" ? [3, 3] : [1, 2],
  b: outcome === "B" ? [6, 5] : outcome === "T" ? [2, 4] : [1, 2],
  outcome,
  pScore: outcome === "P" ? 11 : outcome === "T" ? 6 : 3,
  bScore: outcome === "B" ? 11 : outcome === "T" ? 6 : 3,
  multiplier: null,
});

describe("astraTier", () => {
  it("admin wins over plan, pro only with plan pro", () => {
    expect(astraTier("free", true)).toBe("admin");
    expect(astraTier("pro", false)).toBe("pro");
    expect(astraTier("free", false)).toBe("free");
    expect(astraTier(null, false)).toBe("free");
  });
});

describe("astraAllowance", () => {
  it("gives free members a fixed number of messages in total", () => {
    let usage = { ...EMPTY_USAGE };
    for (let i = 0; i < ASTRA_FREE_MESSAGES; i++) {
      expect(astraAllowance(usage, "free", NOW).allowed).toBe(true);
      usage = countMessage(usage, "free", NOW + i * 86_400_000);
    }
    const a = astraAllowance(usage, "free", NOW + 10 * 86_400_000);
    expect(a).toMatchObject({ allowed: false, remaining: 0, reason: "free_used" });
  });

  it("gives Pro a daily limit that resets the next UTC day", () => {
    const full = { ...EMPTY_USAGE, day: "2026-12-05", dayCount: ASTRA_DAILY_LIMIT };
    expect(astraAllowance(full, "pro", NOW)).toMatchObject({
      allowed: false,
      reason: "daily_limit",
    });
    expect(astraAllowance(full, "pro", NOW + 86_400_000)).toMatchObject({
      allowed: true,
      remaining: ASTRA_DAILY_LIMIT,
    });
  });

  it("never limits admins and Pro messages don't use the free ones", () => {
    expect(astraAllowance({ ...EMPTY_USAGE, freeUsed: 99 }, "admin", NOW).remaining).toBeNull();
    expect(countMessage(EMPTY_USAGE, "pro", NOW).freeUsed).toBe(0);
  });
});

describe("usage file", () => {
  it("keeps only the latest messages", () => {
    let usage: AstraUsage = { ...EMPTY_USAGE, messages: [] };
    for (let i = 0; i < ASTRA_HISTORY_KEEP + 5; i++) {
      usage = appendMessages(usage, { role: "user", content: `m${i}`, at: i });
    }
    expect(usage.messages).toHaveLength(ASTRA_HISTORY_KEEP);
    expect(usage.messages.at(-1)?.content).toBe(`m${ASTRA_HISTORY_KEEP + 4}`);
  });

  it("repairs broken files", () => {
    expect(parseUsage("x")).toEqual(EMPTY_USAGE);
    expect(
      parseUsage({
        freeUsed: -2,
        messages: [
          { role: "system", content: "x" },
          { role: "user", content: "oi", at: 1 },
        ],
      }),
    ).toEqual({
      freeUsed: 0,
      day: "",
      dayCount: 0,
      messages: [{ role: "user", content: "oi", at: 1 }],
    });
  });
});

describe("tableSummary", () => {
  it("describes the table without predicting", () => {
    const outcomes = "PBBPTPPPBBBPBTPPBBPBPPPBBT".split("") as ("P" | "B" | "T")[];
    const rounds = outcomes.map(round);
    const text = tableSummary(rounds, { running: true });
    expect(text).toContain("Robô de sinais: ligado");
    expect(text).toContain("Rodadas desde o último empate: 0");
    expect(text).toMatch(/Frequência nas últimas 20/);
  });

  it("says when there is no data", () => {
    expect(tableSummary([], null)).toContain("Sem rodadas recentes");
  });

  it("puts the table data and the rules in the prompt", () => {
    const prompt = astraSystemPrompt("DADOS-X", "5 de dezembro de 2026");
    expect(prompt).toContain("DADOS-X");
    expect(prompt).toContain("independentes");
    expect(prompt).toContain(`${ASTRA_FREE_MESSAGES} mensagens grátis`);
  });
});
