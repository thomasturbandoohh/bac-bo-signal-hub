import { describe, expect, it } from "vitest";
import { formatKz, planState, proofProblem, proofType } from "./plan";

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
    expect(
      planState({ plan: "free", trial_ends_at: null, created_at: inDays(-8) }, false, now)
        .hasAccess,
    ).toBe(false);
  });
  it("a new account without a saved end date still gets 7 free days", () => {
    const s = planState({ plan: null, trial_ends_at: null, created_at: inDays(-1) }, false, now);
    expect(s).toMatchObject({ onTrial: true, trialDaysLeft: 6, hasAccess: true });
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
  it("recognises PDFs sent by phones with a missing or generic type", () => {
    expect(proofType({ type: "", name: "comprovativo.PDF" })).toBe("application/pdf");
    expect(proofType({ type: "application/octet-stream", name: "a.pdf" })).toBe("application/pdf");
    expect(proofType({ type: "application/x-pdf", name: "a" })).toBe("application/pdf");
    expect(proofProblem({ size: 1000, type: "", name: "talão.pdf" })).toBeNull();
    expect(proofType({ type: "", name: "nota.txt" })).toBeNull();
  });
  it("formats kwanzas with dots", () => {
    expect(formatKz(10000)).toBe("10.000 Kz");
  });
  it("admin Pro lasts until its end date and ends the free week for good", () => {
    const day = 86_400_000;
    const on = planState(
      { created_at: inDays(-1), pro_until: now + 30 * day, trial_used: true },
      false,
      now,
    );
    expect(on).toMatchObject({ isPro: true, onTrial: false, proDaysLeft: 30, hasAccess: true });
    const off = planState(
      { created_at: inDays(-1), pro_until: now - 1, trial_used: true },
      false,
      now,
    );
    expect(off).toMatchObject({ isPro: false, onTrial: false, hasAccess: false });
  });
});
