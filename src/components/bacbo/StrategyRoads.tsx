import { memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { Outcome } from "@/lib/bacbo-engine";
import { bigRoad, derivedRoadCells, winningTotal, type ScoredRound } from "@/lib/strategy-patterns";
import { cn } from "@/lib/utils";

/** Highlight tone of a round for the selected pattern; undefined = not part of it. */
export type Tone = "on" | "green" | "red";
export type Highlights = Map<number, Tone> | null;

export const ROWS = 6;

const FILL: Record<Outcome, string> = {
  P: "bg-[#1f6ee8]",
  B: "bg-[#dd2a33]",
  T: "bg-[#e3a514]",
};
const RING: Record<"P" | "B", string> = {
  P: "border-[#3b82f6]",
  B: "border-[#ef4444]",
};
/** Soft tint behind the rounds of the selected pattern: no borders, the rest just fades. */
const TONE_CELL: Record<Tone, string> = {
  on: "bg-white/[0.06]",
  green: "bg-[rgba(34,197,94,0.14)]",
  red: "bg-[rgba(244,63,94,0.14)]",
};

/**
 * Dark board with fine grid lines. The rounded frame sits on the scroller itself, so the
 * corners stay rounded while the board slides; it opens on the newest column, like the game.
 */
function Board({
  cols,
  minCell,
  children,
  label,
}: {
  cols: number;
  minCell: number;
  children: (col: number, row: number) => ReactNode;
  label: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  // Follow new rounds only while the user is at the newest column, never mid-slide.
  const pinned = useRef(true);
  useEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollLeft = el.scrollWidth;
  }, [cols]);
  const onScroll = () => {
    const el = scroller.current;
    if (el) pinned.current = el.scrollWidth - el.clientWidth - el.scrollLeft < 24;
  };

  return (
    <div className="overflow-hidden rounded-[5px] border border-white/10 bg-[#121722] [transform:translateZ(0)]">
      <div
        ref={scroller}
        onScroll={onScroll}
        className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div
          role="img"
          aria-label={label}
          className="grid"
          style={{
            width: `max(100%, ${cols * minCell}px)`,
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${ROWS}, auto)`,
            gridAutoFlow: "column",
            contain: "layout paint",
          }}
        >
          {Array.from({ length: cols * ROWS }, (_, k) => {
            const col = Math.floor(k / ROWS);
            const row = k % ROWS;
            return (
              <div
                key={k}
                className={cn(
                  "relative aspect-square border-b border-r border-white/[0.06]",
                  row === ROWS - 1 && "border-b-0",
                  col === cols - 1 && "border-r-0",
                )}
              >
                {children(col, row)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** "Histórico da mesa": one bead per round, top to bottom, with the winning total inside. */
export const BeadRoad = memo(function BeadRoad({
  rounds,
  highlights,
}: {
  rounds: ScoredRound[];
  highlights: Highlights;
}) {
  const cols = Math.max(12, Math.ceil(rounds.length / ROWS) + 1);
  const filtering = !!highlights;
  return (
    <Board cols={cols} minCell={28} label={`Histórico de ${rounds.length} rodadas em números`}>
      {(col, row) => {
        const i = col * ROWS + row;
        const r = rounds[i];
        if (!r) return null;
        const tone = highlights?.get(i);
        const latest = i === rounds.length - 1;
        return (
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center transition-[background-color,opacity] duration-300 motion-reduce:transition-none",
              tone && TONE_CELL[tone],
              filtering && !tone && "opacity-25",
            )}
          >
            <span
              className={cn(
                "flex h-[84%] w-[84%] items-center justify-center rounded-full font-display text-[0.6875rem] font-black leading-none text-white tabular-nums shadow-[inset_0_-2px_0_rgba(0,0,0,0.18)] sm:text-xs",
                FILL[r.outcome],
                latest && !filtering && "ring-2 ring-white/45",
              )}
              title={`${r.outcome === "P" ? "Player" : r.outcome === "B" ? "Banker" : "Empate"} ${r.pScore} x ${r.bScore}`}
            >
              {winningTotal(r)}
            </span>
          </div>
        );
      }}
    </Board>
  );
});

/** "Roadmap" (estrada grande): hollow circles per run, ties as a gold slash. */
export const BigRoadMap = memo(function BigRoadMap({
  rounds,
  highlights,
}: {
  rounds: ScoredRound[];
  highlights: Highlights;
}) {
  const cells = useMemo(
    () =>
      bigRoad(
        rounds.map((r) => r.outcome),
        ROWS,
      ),
    [rounds],
  );
  const byPos = useMemo(() => new Map(cells.map((c) => [`${c.col}:${c.row}`, c])), [cells]);
  const usedCols = cells.reduce((m, c) => Math.max(m, c.col + 1), 0);
  const cols = Math.max(24, usedCols + 2);
  const filtering = !!highlights;

  return (
    <Board cols={cols} minCell={22} label="Roadmap: estrada grande da mesa">
      {(col, row) => {
        const c = byPos.get(`${col}:${row}`);
        if (!c) return null;
        const tone =
          highlights?.get(c.index) ?? c.ties.map((t) => highlights?.get(t)).find(Boolean);
        return (
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center transition-[background-color,opacity] duration-300 motion-reduce:transition-none",
              tone && TONE_CELL[tone],
              filtering && !tone && "opacity-25",
            )}
          >
            <span
              className={cn(
                "relative block h-[78%] w-[78%] rounded-full border-[2.5px] bg-transparent",
                RING[c.side],
              )}
            >
              {c.ties.length > 0 && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute left-1/2 top-1/2 h-[2.5px] w-[135%] -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-[#e3a514]"
                  />
                  {c.ties.length > 1 && (
                    <span className="absolute inset-0 flex items-center justify-center text-[0.5rem] font-black text-[#f2c14e]">
                      {c.ties.length}
                    </span>
                  )}
                </>
              )}
            </span>
          </div>
        );
      }}
    </Board>
  );
});

/** "Palitinhos" (Cockroach Road): red or blue slashes derived from the big road, like the game. */
export const CockroachRoadMap = memo(function CockroachRoadMap({
  rounds,
}: {
  rounds: ScoredRound[];
}) {
  const cells = useMemo(
    () =>
      derivedRoadCells(
        rounds.map((r) => r.outcome),
        3,
        ROWS,
      ),
    [rounds],
  );
  const byPos = useMemo(() => new Map(cells.map((c) => [`${c.col}:${c.row}`, c])), [cells]);
  const usedCols = cells.reduce((m, c) => Math.max(m, c.col + 1), 0);
  const cols = Math.max(24, usedCols + 2);
  const last = cells[cells.length - 1];

  return (
    <Board cols={cols} minCell={22} label="Palitinhos: estrada derivada da mesa">
      {(col, row) => {
        const c = byPos.get(`${col}:${row}`);
        if (!c) return null;
        return (
          <div className="absolute inset-0 flex items-center justify-center">
            <span
              aria-hidden="true"
              className={cn(
                "block h-[3px] w-[82%] -rotate-[55deg] rounded-full",
                c.mark === "R" ? "bg-[#ef4444]" : "bg-[#3b82f6]",
                c === last && "shadow-[0_0_6px_rgba(255,255,255,0.55)]",
              )}
            />
          </div>
        );
      }}
    </Board>
  );
});
