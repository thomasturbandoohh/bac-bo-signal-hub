import { describe, expect, it } from "vitest";
import { formatKz, planState, proofProblem } from "./plan";

const now = Date.parse("2026-12-05T12:00:00Z");
const inDays = (d: number) => new Date(now + d * 86_400_000).toISOString();

describe("planState", () => {
  it("gives access during the free week and counts the days left", () => {
    const s = planState({ plan: "free", trial_ends_at: inDays(2.5) }, false, now);
    expect(s).toMatchObject({ isPro: false, onTrial: true, trialDaysLeft: 3, hasAccess: true });
  });
  it("blocks a free account once the week is over", () => {
    expect(planState({ plan: "free", trial_ends_at: inDays(-1) }, false, now).hasAccess).toBe(
      false,
    );
    expect(planState({ plan: "free", trial_ends_at: null }, false, now).hasAccess).toBe(false);
  });
  it("Pro is lifetime and admins always pass", () => {
    expect(planState({ plan: "pro", trial_ends_at: inDays(-30) }, false, now)).toMatchObject({
      isPro: true,
      onTrial: false,
      hasAccess: true,
    });
    expect(planState({ plan: "free", trial_ends_at: null }, true, now).hasAccess).toBe(true);
  });
});

describe("proof checks", () => {
  it("accepts photos and PDFs up to 5 MB", () => {
    expect(proofProblem({ size: 1000, type: "image/jpeg" })).toBeNull();
    expect(proofProblem({ size: 1000, type: "application/pdf" })).toBeNull();
    expect(proofProblem({ size: 6 * 1024 * 1024, type: "image/png" })).toMatch(/5 MB/);
    expect(proofProblem({ size: 1000, type: "text/plain" })).toMatch(/PDF/);
  });
  it("formats kwanzas with dots", () => {
    expect(formatKz(10000)).toBe("10.000 Kz");
  });
});
