import { describe, expect, it } from "vitest";
import {
  collectGrants,
  isProActive,
  nextUntil,
  parseProFile,
  proDaysLeft,
  proFileName,
} from "./pro";

const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const DAY = 86_400_000;
const NOW = Date.parse("2026-12-06T12:00:00Z");

describe("pro grants", () => {
  it("round-trips file names and ignores others", () => {
    expect(parseProFile(proFileName(ID, NOW))).toEqual({ userId: ID, until: NOW });
    expect(parseProFile(".emptyFolderPlaceholder")).toBeNull();
    expect(collectGrants([`${ID}_${NOW}`, `${ID}_${NOW + 5}`, "x"])).toEqual({
      [ID]: { until: NOW + 5 },
    });
  });

  it("activates for 30 days, renews on top, deactivates now", () => {
    expect(nextUntil("activate", null, NOW)).toBe(NOW + 30 * DAY);
    expect(nextUntil("renew", { until: NOW + 10 * DAY }, NOW)).toBe(NOW + 40 * DAY);
    expect(nextUntil("renew", { until: NOW - DAY }, NOW)).toBe(NOW + 30 * DAY);
    expect(nextUntil("deactivate", { until: NOW + DAY }, NOW)).toBe(NOW);
  });

  it("counts days left", () => {
    expect(isProActive({ until: NOW }, NOW)).toBe(false);
    expect(proDaysLeft({ until: NOW + 30 * DAY }, NOW)).toBe(30);
    expect(proDaysLeft({ until: NOW + 1 }, NOW)).toBe(1);
    expect(proDaysLeft({ until: NOW - 1 }, NOW)).toBe(0);
  });
});
