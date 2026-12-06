import { describe, expect, it } from "vitest";
import { parseProGrants, withPro } from "./pro";

describe("pro grants", () => {
  it("ignores broken entries", () => {
    expect(parseProGrants(null)).toEqual({});
    expect(parseProGrants([1])).toEqual({});
    expect(parseProGrants({ a: { since: "x", by: "b" }, c: 3, d: { since: 1 } })).toEqual({
      a: { since: "x", by: "b" },
    });
  });

  it("activates and deactivates without touching others", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    const start = { other: { since: "s", by: "b" } };
    const on = withPro(start, "u1", true, "admin", now);
    expect(on["u1"]).toEqual({ since: now.toISOString(), by: "admin" });
    expect(on["other"]).toEqual(start.other);
    expect(withPro(on, "u1", true, "x")["u1"]).toEqual(on["u1"]);
    const off = withPro(on, "u1", false, "admin");
    expect(off).toEqual(start);
    expect(start).toEqual({ other: { since: "s", by: "b" } });
  });
});
