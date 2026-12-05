import { describe, expect, it } from "vitest";
import { stableStart } from "./stable-window";

const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `r${from + i}`);

describe("stableStart", () => {
  it("shows everything while there is room", () => {
    expect(stableStart(ids(40), null, 100, 6)).toBe(0);
  });
  it("keeps rounds in place as new ones arrive", () => {
    const a = ids(100);
    const s1 = stableStart(a, null, 100, 6);
    const b = ids(101); // one more round
    const s2 = stableStart(b, b[s1]!, 100, 6);
    // Overflow drops a whole column, never a single bead.
    expect(s2 - s1).toBe(6);
    const c = ids(102);
    expect(stableStart(c, c[s2]!, 100, 6)).toBe(s2);
  });
  it("never shows more than the limit", () => {
    for (let n = 1; n < 300; n++) {
      const a = ids(n);
      expect(n - stableStart(a, null, 100, 6)).toBeLessThanOrEqual(100);
    }
  });
  it("starts the window on a column boundary from the newest round", () => {
    const a = ids(250);
    const s = stableStart(a, null, 100, 6);
    expect((250 - s) % 6).toBe(250 % 6 === 0 ? 0 : 250 % 6);
  });
});
