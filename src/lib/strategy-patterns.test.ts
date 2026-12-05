import { describe, expect, it } from "vitest";
import type { Outcome } from "./bacbo-engine";
import {
  bigRoad,
  findStrategyPatterns,
  highlightMap,
  sideRuns,
  type ScoredRound,
} from "./strategy-patterns";

const r = (outcome: Outcome, pScore = 7, bScore = 5): ScoredRound => ({
  outcome,
  p: [1, 1],
  b: [1, 1],
  pScore: outcome === "B" ? Math.min(pScore, bScore) : pScore,
  bScore: outcome === "B" ? Math.max(pScore, bScore) : outcome === "T" ? pScore : bScore,
});
const seq = (s: string) => s.split("").map((c) => r(c as Outcome));
const byId = (rounds: ScoredRound[], id: string) =>
  findStrategyPatterns(rounds).find((p) => p.id === id)!;

describe("sideRuns", () => {
  it("ignores ties inside a run", () => {
    expect(sideRuns(["P", "T", "P", "B"]).map((x) => x.idx)).toEqual([[0, 2], [3]]);
  });
});

describe("pattern finder", () => {
  it("finds surf runs of 3+", () => {
    const p = byId(seq("BPPPBBP"), "surf");
    expect(p.groups.map((g) => g.indices)).toEqual([[1, 2, 3]]);
  });

  it("finds 3-1-3 and marks it active when it ends on the latest round", () => {
    const p = byId(seq("PPPBPPP"), "3-1-3");
    expect(p.groups).toHaveLength(1);
    expect(p.active).toBe(true);
  });

  it("finds decreasing winning totals", () => {
    const totals = [12, 10, 9, 7, 8];
    const rounds = totals.map((t) => r("P", t, 2));
    expect(byId(rounds, "decrescente").groups.map((g) => g.indices)).toEqual([[0, 1, 2, 3]]);
  });

  it("finds a tie that repeats the side before it", () => {
    expect(byId(seq("BPTPB"), "lado-pos-empate").groups.map((g) => g.indices)).toEqual([[1, 2, 3]]);
  });

  it("only looks at the last 50 rounds", () => {
    const rounds = [...seq("PPPPPP"), ...seq("PB".repeat(25))];
    expect(byId(rounds, "surf").groups).toHaveLength(0);
  });

  it("scores robot patterns with green/red results", () => {
    const robot = findStrategyPatterns(seq("PPPPBPBPBBPPPBPB")).filter(
      (p) => p.category === "robo",
    );
    expect(robot.length).toBeGreaterThan(0);
    for (const p of robot) expect(p.hits).toBeLessThanOrEqual(p.entries!);
  });
});

describe("highlightMap", () => {
  it("marks the result round of robot entries", () => {
    const map = highlightMap({
      id: "x",
      name: "x",
      category: "robo",
      description: "",
      active: false,
      groups: [{ indices: [3, 4], green: false }],
    });
    expect(map.get(3)).toBe("on");
    expect(map.get(4)).toBe("red");
  });
});

describe("bigRoad", () => {
  it("opens a column per run and stacks ties on the last cell", () => {
    const cells = bigRoad(["P", "P", "T", "B"]);
    expect(cells.map((c) => [c.col, c.row])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
    ]);
    expect(cells[1]!.ties).toEqual([2]);
  });

  it("turns right along the bottom after 6 rows (dragon tail)", () => {
    const cells = bigRoad(Array(8).fill("P") as Outcome[]);
    expect(cells.slice(5).map((c) => [c.col, c.row])).toEqual([
      [0, 5],
      [1, 5],
      [2, 5],
    ]);
  });
});

describe("cockroach road", () => {
  it("starts on the 4th run's 2nd round, or the 5th run", async () => {
    const { derivedRoad } = await import("./strategy-patterns");
    // runs: B, P, B, P(2) -> mark for the 2nd P of run 4 (col 3, row 1)
    expect(derivedRoad(["B", "P", "B", "P"], 3)).toEqual([]);
    // run 0 has length 1 (stopped before row 1) -> blue
    expect(derivedRoad(["B", "P", "B", "P", "P"], 3)).toEqual(["B"]);
    // ties never count
    expect(derivedRoad(["B", "T", "P", "B", "T", "P", "P"], 3)).toEqual(["B"]);
  });
  it("new run compares the two runs before it", async () => {
    const { derivedRoad } = await import("./strategy-patterns");
    // runs B1 P1 B1 P1 then B -> compare run3 (1) with run0 (1): red
    expect(derivedRoad(["B", "P", "B", "P", "B"], 3)).toEqual(["R"]);
    // runs B2 P1 B1 P1 then B -> run3 (1) vs run0 (2): blue
    expect(derivedRoad(["B", "B", "P", "B", "P", "B"], 3)).toEqual(["B"]);
  });
  it("big eye boy follows the same rules with offset 1", async () => {
    const { derivedRoad } = await import("./strategy-patterns");
    // B P P: col1 row1, run0 length1 == row1 -> blue
    expect(derivedRoad(["B", "P", "P"], 1)).toEqual(["B"]);
    // B B P P: col1 row1, run0 length2 > 1 -> red
    expect(derivedRoad(["B", "B", "P", "P"], 1)).toEqual(["R"]);
  });
});
