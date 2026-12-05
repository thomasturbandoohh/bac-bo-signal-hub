/**
 * Pattern finder for the Estratégias page. Pure functions over the stored rounds (oldest first):
 * each pattern returns the groups of round indices where it appeared, so the bead road and the big
 * road can light them up. Everything here describes rounds that already happened; nothing predicts
 * the next one.
 */
import { BASE_GREEN, isGreen, matchPatterns, type Outcome, type Round } from "./bacbo-engine";

/** Rounds shown and analysed on the page. */
export const STRATEGY_WINDOW = 50;

export interface ScoredRound extends Round {
  pScore: number;
  bScore: number;
}

export type PatternCategory = "sequencias" | "numeros" | "empates" | "robo";

export const CATEGORY_LABEL: Record<PatternCategory, string> = {
  robo: "Robô · mais pagando",
  sequencias: "Sequências de cor",
  numeros: "Números",
  empates: "Empates",
};

export interface PatternGroup {
  /** Round indices (into the analysed window) that form this occurrence. */
  indices: number[];
  /** Only for robot patterns: whether the entry that followed was green (side or tie). */
  green?: boolean;
}

export interface PatternResult {
  id: string;
  name: string;
  category: PatternCategory;
  description: string;
  groups: PatternGroup[];
  /** The latest occurrence touches the latest round: the pattern is on the table right now. */
  active: boolean;
  /** Robot patterns: entries replayed in the window and how many were green. */
  entries?: number;
  hits?: number;
}

/** Winning total of a round (the tie total on a tie). */
export const winningTotal = (r: ScoredRound) => Math.max(r.pScore, r.bScore);

interface SideRun {
  side: "P" | "B";
  /** Indices of the side rounds in the run (ties between them are not part of a run). */
  idx: number[];
}

/** Runs of the same side, ignoring ties (exactly like the big road columns). */
export function sideRuns(outcomes: Outcome[]): SideRun[] {
  const runs: SideRun[] = [];
  outcomes.forEach((o, i) => {
    if (o === "T") return;
    const last = runs[runs.length - 1];
    if (last && last.side === o) last.idx.push(i);
    else runs.push({ side: o, idx: [i] });
  });
  return runs;
}

/** Every place where consecutive run lengths match `shape` (e.g. [3, 1, 3]). */
function runShape(runs: SideRun[], shape: number[]): PatternGroup[] {
  const out: PatternGroup[] = [];
  for (let s = 0; s + shape.length <= runs.length; s++) {
    if (shape.every((len, k) => runs[s + k]!.idx.length === len)) {
      out.push({ indices: runs.slice(s, s + shape.length).flatMap((r) => r.idx) });
    }
  }
  return out;
}

/** Longest stretches of consecutive runs whose lengths satisfy `ok`, at least `min` runs long. */
function runStretches(runs: SideRun[], ok: (len: number) => boolean, min: number): PatternGroup[] {
  const out: PatternGroup[] = [];
  let start = -1;
  for (let i = 0; i <= runs.length; i++) {
    const good = i < runs.length && ok(runs[i]!.idx.length);
    if (good && start < 0) start = i;
    if (!good && start >= 0) {
      if (i - start >= min) out.push({ indices: runs.slice(start, i).flatMap((r) => r.idx) });
      start = -1;
    }
  }
  return out;
}

/** Stretches of consecutive rounds where `step(prev, cur)` holds, at least `min` rounds long. */
function roundStretches(
  rounds: ScoredRound[],
  step: (prev: ScoredRound, cur: ScoredRound) => boolean,
  min: number,
): PatternGroup[] {
  const out: PatternGroup[] = [];
  let start = 0;
  for (let i = 1; i <= rounds.length; i++) {
    const good = i < rounds.length && step(rounds[i - 1]!, rounds[i]!);
    if (!good) {
      if (i - start >= min) out.push({ indices: range(start, i) });
      start = i;
    }
  }
  return out;
}

const range = (from: number, to: number) => Array.from({ length: to - from }, (_, k) => from + k);

interface Detector {
  id: string;
  name: string;
  category: Exclude<PatternCategory, "robo">;
  description: string;
  find: (rounds: ScoredRound[], runs: SideRun[]) => PatternGroup[];
}

const DETECTORS: Detector[] = [
  {
    id: "surf",
    name: "Surf",
    category: "sequencias",
    description: "3 ou mais vitórias seguidas do mesmo lado.",
    find: (_r, runs) => runs.filter((r) => r.idx.length >= 3).map((r) => ({ indices: r.idx })),
  },
  {
    id: "xadrez",
    name: "Xadrez 1-1-1",
    category: "sequencias",
    description: "Lados a alternar rodada a rodada, 4 ou mais vezes seguidas.",
    find: (_r, runs) => runStretches(runs, (len) => len === 1, 4),
  },
  {
    id: "par-2-2",
    name: "Parzinho 2-2",
    category: "sequencias",
    description: "Blocos de 2 do mesmo lado, um atrás do outro (3 ou mais blocos).",
    find: (_r, runs) => runStretches(runs, (len) => len === 2, 3),
  },
  {
    id: "2-1-2",
    name: "2-1-2",
    category: "sequencias",
    description: "Bloco de 2, um isolado do outro lado e de novo um bloco de 2.",
    find: (_r, runs) => runShape(runs, [2, 1, 2]),
  },
  {
    id: "1-2-1",
    name: "1-2-1",
    category: "sequencias",
    description: "Um isolado, um bloco de 2 e de novo um isolado.",
    find: (_r, runs) => runShape(runs, [1, 2, 1]),
  },
  {
    id: "3-1-3",
    name: "3-1-3",
    category: "sequencias",
    description: "Bloco de 3, um isolado do outro lado e outro bloco de 3.",
    find: (_r, runs) => runShape(runs, [3, 1, 3]),
  },
  {
    id: "3-2-3",
    name: "3-2-3",
    category: "sequencias",
    description: "Bloco de 3, dois do outro lado e outro bloco de 3.",
    find: (_r, runs) => runShape(runs, [3, 2, 3]),
  },
  {
    id: "rampa",
    name: "Rampa crescente",
    category: "sequencias",
    description: "Blocos a crescer: 1, depois 2, depois 3 ou mais.",
    find: (_r, runs) => {
      const out: PatternGroup[] = [];
      for (let s = 0; s + 3 <= runs.length; s++) {
        const [a, b, c] = [runs[s]!, runs[s + 1]!, runs[s + 2]!].map((r) => r.idx.length);
        if (a! < b! && b! < c!) out.push({ indices: runs.slice(s, s + 3).flatMap((r) => r.idx) });
      }
      return out;
    },
  },
  {
    id: "rampa-invertida",
    name: "Rampa decrescente",
    category: "sequencias",
    description: "Blocos a diminuir: 3 ou mais, depois 2, depois 1.",
    find: (_r, runs) => {
      const out: PatternGroup[] = [];
      for (let s = 0; s + 3 <= runs.length; s++) {
        const [a, b, c] = [runs[s]!, runs[s + 1]!, runs[s + 2]!].map((r) => r.idx.length);
        if (a! > b! && b! > c!) out.push({ indices: runs.slice(s, s + 3).flatMap((r) => r.idx) });
      }
      return out;
    },
  },
  {
    id: "repeticao",
    name: "Repetição de bloco",
    category: "sequencias",
    description: "O mesmo desenho de blocos repete-se (ex.: 3-1 e logo 3-1).",
    find: (_r, runs) => {
      const out: PatternGroup[] = [];
      for (let s = 0; s + 4 <= runs.length; s++) {
        const l = runs.slice(s, s + 4).map((r) => r.idx.length);
        if (l[0] === l[2] && l[1] === l[3] && l[0] !== l[1]) {
          out.push({ indices: runs.slice(s, s + 4).flatMap((r) => r.idx) });
        }
      }
      return out;
    },
  },
  {
    id: "quebra-surf",
    name: "Quebra de surf",
    category: "sequencias",
    description: "Um surf de 4 ou mais foi cortado pelo outro lado.",
    find: (_r, runs) => {
      const out: PatternGroup[] = [];
      for (let s = 0; s + 1 < runs.length; s++) {
        const run = runs[s]!;
        if (run.idx.length >= 4)
          out.push({ indices: [...run.idx.slice(-3), runs[s + 1]!.idx[0]!] });
      }
      return out;
    },
  },
  {
    id: "crescente",
    name: "Números crescentes",
    category: "numeros",
    description: "O total vencedor sobe 4 ou mais rodadas seguidas (ex.: 7, 8, 9, 11).",
    find: (rounds) => roundStretches(rounds, (a, b) => winningTotal(b) > winningTotal(a), 4),
  },
  {
    id: "decrescente",
    name: "Números decrescentes",
    category: "numeros",
    description: "O total vencedor desce 4 ou mais rodadas seguidas (ex.: 12, 10, 9, 7).",
    find: (rounds) => roundStretches(rounds, (a, b) => winningTotal(b) < winningTotal(a), 4),
  },
  {
    id: "escada",
    name: "Escada numérica",
    category: "numeros",
    description: "Totais em sequência de 1 em 1, a subir ou a descer (ex.: 8, 9, 10).",
    find: (rounds) => [
      ...roundStretches(rounds, (a, b) => winningTotal(b) - winningTotal(a) === 1, 3),
      ...roundStretches(rounds, (a, b) => winningTotal(a) - winningTotal(b) === 1, 3),
    ],
  },
  {
    id: "repetido",
    name: "Número repetido",
    category: "numeros",
    description: "O mesmo total vencedor em rodadas seguidas.",
    find: (rounds) => roundStretches(rounds, (a, b) => winningTotal(a) === winningTotal(b), 2),
  },
  {
    id: "altos",
    name: "Totais altos seguidos",
    category: "numeros",
    description: "Total vencedor de 10 ou mais em 3 ou mais rodadas seguidas.",
    find: (rounds) =>
      roundStretches(rounds, (a, b) => winningTotal(a) >= 10 && winningTotal(b) >= 10, 3),
  },
  {
    id: "apertado",
    name: "Vitória por 1 ponto",
    category: "numeros",
    description: "Rodadas decididas por apenas 1 ponto de diferença.",
    find: (rounds) =>
      rounds.flatMap((r, i) => (Math.abs(r.pScore - r.bScore) === 1 ? [{ indices: [i] }] : [])),
  },
  {
    id: "empate",
    name: "Empates",
    category: "empates",
    description: "Todas as rodadas que deram empate.",
    find: (rounds) => rounds.flatMap((r, i) => (r.outcome === "T" ? [{ indices: [i] }] : [])),
  },
  {
    id: "empates-proximos",
    name: "Empates próximos",
    category: "empates",
    description: "Dois empates com 5 rodadas ou menos entre eles.",
    find: (rounds) => {
      const ties = rounds.flatMap((r, i) => (r.outcome === "T" ? [i] : []));
      const out: PatternGroup[] = [];
      for (let k = 1; k < ties.length; k++) {
        if (ties[k]! - ties[k - 1]! <= 6) out.push({ indices: range(ties[k - 1]!, ties[k]! + 1) });
      }
      return out;
    },
  },
  {
    id: "lado-pos-empate",
    name: "Repete após empate",
    category: "empates",
    description: "Depois do empate, sai o mesmo lado que tinha ganho antes dele.",
    find: (rounds) => {
      const out: PatternGroup[] = [];
      rounds.forEach((r, i) => {
        if (r.outcome !== "T" || i === 0 || i + 1 >= rounds.length) return;
        const before = rounds[i - 1]!.outcome;
        const after = rounds[i + 1]!.outcome;
        if (before !== "T" && before === after) out.push({ indices: [i - 1, i, i + 1] });
      });
      return out;
    },
  },
];

/**
 * Replays the robot's own pattern engine over the window: for every round, which engine patterns
 * were formed just before it and whether the side they pointed to (or a tie) came.
 * `history` is the full history; only rounds inside the last `window` are scored.
 */
export function replayEnginePatterns(history: Round[], window = STRATEGY_WINDOW) {
  const outcomes = history.map((r) => r.outcome);
  const offset = Math.max(0, history.length - window);
  const map = new Map<string, PatternGroup[]>();
  for (let j = Math.max(offset, 4); j < history.length; j++) {
    const seen = new Set<string>();
    for (const m of matchPatterns(outcomes.slice(0, j), history.slice(0, j))) {
      if (seen.has(m.pattern)) continue;
      seen.add(m.pattern);
      const groups = map.get(m.pattern) ?? [];
      const trigger = j - 1 - offset;
      groups.push({
        indices: trigger >= 0 ? [trigger, j - offset] : [j - offset],
        green: isGreen(m.side, outcomes[j]!),
      });
      map.set(m.pattern, groups);
    }
  }
  return map;
}

/** All patterns for the page, over the last `window` rounds of `history` (oldest first). */
export function findStrategyPatterns(
  history: ScoredRound[],
  window = STRATEGY_WINDOW,
): PatternResult[] {
  const rounds = history.slice(-window);
  const last = rounds.length - 1;
  const runs = sideRuns(rounds.map((r) => r.outcome));
  const isActive = (groups: PatternGroup[]) =>
    groups.some((g) => g.indices[g.indices.length - 1] === last);

  const own: PatternResult[] = DETECTORS.map((d) => {
    const groups = d.find(rounds, runs);
    return {
      id: d.id,
      name: d.name,
      category: d.category,
      description: d.description,
      groups,
      active: last >= 0 && isActive(groups),
    };
  });

  const robot: PatternResult[] = [...replayEnginePatterns(history, window)].map(
    ([name, groups]) => {
      const hits = groups.filter((g) => g.green).length;
      return {
        id: `robo:${name}`,
        name,
        category: "robo" as const,
        description: "Padrão do motor do robô: casa onde se formou e a rodada seguinte.",
        groups,
        active: false,
        entries: groups.length,
        hits,
      };
    },
  );
  // Most paying first: hit rate (with a light pull to the table odds so 1/1 doesn't top the list).
  robot.sort((a, b) => paying(b) - paying(a) || (b.entries ?? 0) - (a.entries ?? 0));

  return [...robot, ...own];
}

/** Hit rate pulled toward the table's base odds by 3 imaginary entries. */
export function paying(p: Pick<PatternResult, "hits" | "entries">): number {
  return ((p.hits ?? 0) + 3 * BASE_GREEN) / ((p.entries ?? 0) + 3);
}

/** Round index → highlight tone for the selected pattern. */
export function highlightMap(pattern: PatternResult | null): Map<number, "on" | "green" | "red"> {
  const out = new Map<number, "on" | "green" | "red">();
  if (!pattern) return out;
  for (const g of pattern.groups) {
    g.indices.forEach((i, k) => {
      const isResult = g.green !== undefined && k === g.indices.length - 1;
      const tone = isResult ? (g.green ? "green" : "red") : "on";
      if (out.get(i) !== "green" && out.get(i) !== "red") out.set(i, tone);
    });
  }
  return out;
}

export interface BigRoadCell {
  col: number;
  row: number;
  side: "P" | "B";
  /** Round index of this cell. */
  index: number;
  /** Ties that came right after this cell (round indices). */
  ties: number[];
}

/**
 * Big road (Bac Bo "estrada grande"): one column per run of the same side, 6 rows, ties drawn
 * on the previous cell, and the run turns right along the bottom when it hits row 6 or a used cell
 * ("cauda de dragão"). Ties before the first side round go on the first cell.
 */
export function bigRoad(outcomes: Outcome[], rows = 6): BigRoadCell[] {
  const cells: BigRoadCell[] = [];
  const used = new Set<string>();
  const key = (c: number, r: number) => `${c}:${r}`;
  let leadTies: number[] = [];
  let streakCol = -1;
  let cur: BigRoadCell | null = null;
  let turned = false;

  outcomes.forEach((o, i) => {
    if (o === "T") {
      if (cur) cur.ties.push(i);
      else leadTies.push(i);
      return;
    }
    let col: number;
    let row: number;
    if (!cur || cur.side !== o) {
      col = streakCol + 1;
      while (used.has(key(col, 0))) col++;
      row = 0;
      streakCol = col;
      turned = false;
    } else if (!turned && cur.row + 1 < rows && !used.has(key(cur.col, cur.row + 1))) {
      col = cur.col;
      row = cur.row + 1;
    } else {
      col = cur.col + 1;
      row = cur.row;
      turned = true;
    }
    const cell: BigRoadCell = { col, row, side: o, index: i, ties: leadTies };
    leadTies = [];
    used.add(key(col, row));
    cells.push(cell);
    cur = cell;
  });
  return cells;
}

/** Colour of a mark in a derived road: red = the road repeats itself, blue = it breaks. */
export type DerivedMark = "R" | "B";

/**
 * Derived roads read the big road's runs (ties ignored), like in the game:
 * offset 1 = Big Eye Boy, 2 = Small Road, 3 = Cockroach Road ("palitinhos").
 * - First cell of a new run: red when the two runs before it (1 and 1 + offset back) have the same length.
 * - Any other cell: red when the run `offset` columns back reaches this row, or also stopped
 *   before the row above; blue when it stopped exactly at the row above.
 */
export function derivedRoad(outcomes: Outcome[], offset: number): DerivedMark[] {
  const runs: number[] = [];
  let last: Outcome | null = null;
  const marks: DerivedMark[] = [];
  for (const o of outcomes) {
    if (o === "T") continue;
    if (o !== last) {
      runs.push(1);
      last = o;
    } else runs[runs.length - 1] = (runs[runs.length - 1] ?? 0) + 1;
    const c = runs.length - 1;
    const r = (runs[c] ?? 1) - 1;
    if (r === 0) {
      if (c - 1 - offset < 0) continue;
      marks.push(runs[c - 1] === runs[c - 1 - offset] ? "R" : "B");
    } else {
      if (c - offset < 0) continue;
      const len = runs[c - offset] ?? 0;
      if (len > r) marks.push("R");
      else marks.push(len === r ? "B" : "R");
    }
  }
  return marks;
}

/** Cells of a derived road on a 6-row board, placed like the big road (same side goes down). */
export function derivedRoadCells(outcomes: Outcome[], offset: number, rows = 6) {
  // Reuse the big-road layout: red marks as one "side", blue marks as the other.
  return bigRoad(
    derivedRoad(outcomes, offset).map((m) => (m === "R" ? "B" : "P")),
    rows,
  ).map((c) => ({ col: c.col, row: c.row, mark: (c.side === "B" ? "R" : "B") as DerivedMark }));
}
