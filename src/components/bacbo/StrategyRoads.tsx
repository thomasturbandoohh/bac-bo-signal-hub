import { memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import type { Outcome } from "@/lib/bacbo-engine";
import { bigRoad, winningTotal, type ScoredRound } from "@/lib/strategy-patterns";
import { cn } from "@/lib/utils";

/** Highlight tone of a round for the selected pattern; undefined = not part of it. */
export type Tone = "on" | "green" | "red";
export type Highlights = Map<number, Tone> | null;

const ROWS = 6;

const FILL: Record<Outcome, string> = {
  P: "bg-[#1f6ee8]",
  B: "bg-[#dd2a33]",
  T: "bg-[#e3a514]",
};
const RING: Record<"P" | "B", string> = {
  P: "border-[#1f6ee8]",
  B: "border-[#dd2a33]",
};
const TONE_RING: Record<Tone, string> = {
  on: "ring-2 ring-[#f2b61f] shadow-[0_0_7px_rgba(242,182,31,0.55)]",
  green: "ring-2 ring-[#16a34a] shadow-[0_0_7px_rgba(22,163,74,0.5)]",
  red: "ring-2 ring-[#e11d48] shadow-[0_0_7px_rgba(225,29,72,0.45)]",
};
const TONE_CELL: Record<Tone, string> = {
  on: "bg-[#fff4d6]",
  green: "bg-[#e3f7ea]",
  red: "bg-[#fde8ec]",
};

/** Light board with grid lines, like the roads in the live game. */
function Board({
  cols,
  cellClass,
  children,
  label,
}: {
  cols: number;
  cellClass?: string;
  children: (col: number, row: number) => ReactNode;
  label: string;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className="grid w-full overflow-hidden rounded-lg border border-[#cfd5dd] bg-white [transform:translateZ(0)]"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${ROWS}, auto)`,
        gridAutoFlow: "column",
      }}
    >
      {Array.from({ length: cols * ROWS }, (_, k) => {
        const col = Math.floor(k / ROWS);
        const row = k % ROWS;
        return (
          <div
            key={k}
            className={cn(
              "relative aspect-square border-b border-r border-[#e3e7ec]",
              row === ROWS - 1 && "border-b-0",
              col === cols - 1 && "border-r-0",
              cellClass,
            )}
          >
            {children(col, row)}
          </div>
        );
      })}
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
  const cols = Math.max(12, Math.ceil(rounds.length / ROWS));
  const filtering = !!highlights;
  return (
    <Board cols={cols} label={`Histórico das últimas ${rounds.length} rodadas em números`}>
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
              filtering && !tone && "opacity-30",
            )}
          >
            <span
              className={cn(
                "flex h-[84%] w-[84%] items-center justify-center rounded-full font-display text-[0.6875rem] font-black leading-none text-white tabular-nums shadow-[inset_0_-2px_0_rgba(0,0,0,0.18)] sm:text-xs",
                FILL[r.outcome],
                tone && TONE_RING[tone],
                latest && !filtering && "ring-2 ring-offset-1 ring-[#94a3b8]",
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
  const scroller = useRef<HTMLDivElement>(null);
  const filtering = !!highlights;

  // Keep the latest column in view, like the game, but never yank the board while the
  // user is sliding back through older columns.
  const pinned = useRef(true);
  useEffect(() => {
    const el = scroller.current;
    if (el && pinned.current) el.scrollLeft = el.scrollWidth;
  }, [usedCols]);
  const onScroll = () => {
    const el = scroller.current;
    if (el) pinned.current = el.scrollWidth - el.clientWidth - el.scrollLeft < 24;
  };

  return (
    <div
      ref={scroller}
      onScroll={onScroll}
      className="-mx-0.5 overflow-x-auto overscroll-x-contain px-0.5 pb-1 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ touchAction: "pan-x pan-y" }}
    >
      <div style={{ width: `max(100%, ${cols * 22}px)`, contain: "layout paint" }}>
        <Board cols={cols} label="Roadmap: estrada grande das últimas rodadas">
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
                  filtering && !tone && "opacity-30",
                )}
              >
                <span
                  className={cn(
                    "relative block h-[78%] w-[78%] rounded-full border-[2.5px] bg-white",
                    RING[c.side],
                    tone && TONE_RING[tone],
                  )}
                >
                  {c.ties.length > 0 && (
                    <>
                      <span
                        aria-hidden="true"
                        className="absolute left-1/2 top-1/2 h-[2.5px] w-[135%] -translate-x-1/2 -translate-y-1/2 -rotate-45 rounded-full bg-[#e3a514]"
                      />
                      {c.ties.length > 1 && (
                        <span className="absolute inset-0 flex items-center justify-center text-[0.5rem] font-black text-[#9a6b00]">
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
      </div>
    </div>
  );
});
