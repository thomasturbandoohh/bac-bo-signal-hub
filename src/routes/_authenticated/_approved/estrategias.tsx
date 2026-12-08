import { useMemo, useRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, Grid3x3, Slash, WifiOff } from "lucide-react";
import { BeadRoad, BigRoadMap, CockroachRoadMap, ROWS } from "@/components/bacbo/StrategyRoads";
import { stableStart } from "@/lib/stable-window";
import { mergeRounds } from "@/lib/live-table";
import { tableHistoryQuery } from "@/lib/queries";
import { useRobot } from "@/lib/robot-context";
import { derivedRoadCells, type ScoredRound } from "@/lib/strategy-patterns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_approved/estrategias")({
  head: () => ({
    meta: [
      { title: "Estratégias — Bac Bo Live" },
      {
        name: "description",
        content: "Roadmap e histórico da mesa Bac Bo Live nas últimas 100 rodadas.",
      },
    ],
  }),
  component: StrategiesPage,
});

const MAX_ROUNDS = 100;
const NO_ROUNDS: ReturnType<typeof useRobot>["historyRounds"] = [];

function StrategiesPage() {
  return <StrategiesBoard />;
}

function StrategiesBoard() {
  const { historyRounds, rounds: liveRounds, liveEnabled, tableError } = useRobot();
  // Only show the table while the live API is on and sending fresh rounds.
  const online = liveEnabled && !tableError && liveRounds.length > 0;
  const stored = useQuery({ ...tableHistoryQuery, enabled: online });
  const merged = useMemo(
    () =>
      online
        ? mergeRounds(
            mergeRounds(stored.data?.rounds ?? NO_ROUNDS, historyRounds),
            liveRounds,
          ).slice(-MAX_ROUNDS * 2)
        : NO_ROUNDS,
    [online, stored.data, historyRounds, liveRounds],
  );
  // The poll hands over a fresh array every few seconds; only recompute when a round lands.
  const key = `${merged.length}:${merged[merged.length - 1]?.id ?? ""}`;
  const latest = useRef(merged);
  latest.current = merged;
  // Like the game: beads keep their place and the oldest column leaves whole, never one by one.
  const anchor = useRef<string | null>(null);
  const rounds = useMemo(() => {
    const all = latest.current;
    const start = stableStart(
      all.map((r) => r.id),
      anchor.current,
      MAX_ROUNDS,
      ROWS,
    );
    anchor.current = all[start]?.id ?? null;
    return all.slice(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className="space-y-3 sm:space-y-3.5">
      <header className="flex items-end justify-between gap-3 pt-1">
        <div>
          <h1 className="font-display text-xl font-black tracking-tight sm:text-2xl">
            Estratégias
          </h1>
          <p className="text-xs font-semibold text-muted-foreground">
            {online && rounds.length
              ? `Histórico da mesa · ${rounds.length} rodadas`
              : "Histórico da mesa"}
          </p>
        </div>
        <LiveBadge live={online} />
      </header>

      {!online ? (
        <Offline />
      ) : (
        <>
          <div className="grid gap-3 sm:gap-3.5 lg:grid-cols-2 lg:gap-4">
            <Card
              icon={<Grid3x3 className="h-4 w-4" />}
              title="Histórico da Mesa"
              subtitle="Cada bolinha é uma rodada, com a soma que venceu"
              stats={<HistoryStats rounds={rounds} />}
            >
              <BeadRoad rounds={rounds} highlights={null} />
            </Card>

            <Card
              icon={<Activity className="h-4 w-4" />}
              title="Roadmap"
              subtitle="Sequências de Player e Banker organizadas em colunas"
              stats={<StreakStats rounds={rounds} />}
            >
              <BigRoadMap rounds={rounds} highlights={null} />
            </Card>

            <Card
              icon={<Slash className="h-4 w-4" />}
              title="Palitinhos"
              subtitle="Mostra se a mesa está repetindo ou quebrando o ritmo"
              stats={<SlashStats rounds={rounds} />}
              className="lg:col-span-2"
            >
              <CockroachRoadMap rounds={rounds} />
            </Card>
          </div>
        </>
      )}

      <p className="px-2 text-center text-[0.6875rem] leading-relaxed text-muted-foreground/80">
        Tudo aqui é histórico observado na mesa e não garante o resultado das próximas rodadas.
      </p>
    </div>
  );
}

function Offline() {
  return (
    <section
      aria-label="Mesa offline"
      className="glass-premium flex flex-col items-center rounded-xl px-4 py-10 text-center"
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] text-destructive">
        <WifiOff className="h-5 w-5" strokeWidth={2.2} />
      </span>
      <h2 className="mt-3 font-display text-base font-extrabold tracking-wide">OFFLINE</h2>
      <p className="mt-1 max-w-[260px] text-xs text-muted-foreground">
        O histórico e o roadmap aparecem aqui quando a API da mesa estiver ligada.
      </p>
    </section>
  );
}

function LiveBadge({ live }: { live: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.6875rem] font-bold",
        live
          ? "border-[#1b5e3a] bg-[#0c2417] text-[#34d399]"
          : "border-white/10 bg-white/5 text-muted-foreground",
      )}
    >
      <span
        className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-[#34d399]" : "bg-muted-foreground")}
      />
      {live ? "Ao vivo" : "Offline"}
    </span>
  );
}

function Card({
  icon,
  title,
  subtitle,
  stats,
  className,
  children,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  stats?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(
        "glass-premium relative flex flex-col overflow-hidden rounded-2xl p-3 ring-1 ring-white/[0.06] sm:p-4",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-tie-glow/40 to-transparent"
      />
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-tie/30 bg-tie/10 text-tie-glow shadow-[0_0_14px_-4px_var(--tie)]">
          {icon}
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-[0.8125rem] font-black uppercase tracking-[0.14em] text-foreground">
            {title}
          </h2>
          <p className="truncate text-[0.6875rem] font-semibold text-muted-foreground">
            {subtitle}
          </p>
        </div>
      </div>
      {stats && <div className="mt-2.5 flex flex-wrap gap-1.5">{stats}</div>}
      <div className="mt-2.5 flex-1 overflow-x-auto rounded-xl bg-background/30 p-1.5">
        {children}
      </div>
    </section>
  );
}

function Chip({ dot, label, value }: { dot?: string; label: string; value: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[0.6875rem] font-semibold text-muted-foreground">
      {dot && <span className={cn("h-2 w-2 rounded-full", dot)} />}
      {label}
      <span className="font-display font-black tabular-nums text-foreground">{value}</span>
    </span>
  );
}

const pct = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : "0%");

function HistoryStats({ rounds }: { rounds: ScoredRound[] }) {
  const total = rounds.length;
  const p = rounds.filter((r) => r.outcome === "P").length;
  const b = rounds.filter((r) => r.outcome === "B").length;
  const t = total - p - b;
  return (
    <>
      <Chip dot="bg-[#1f6ee8]" label="Player" value={pct(p, total)} />
      <Chip dot="bg-[#dd2a33]" label="Banker" value={pct(b, total)} />
      <Chip dot="bg-[#e3a514]" label="Empate" value={pct(t, total)} />
    </>
  );
}

function StreakStats({ rounds }: { rounds: ScoredRound[] }) {
  const sides = rounds.map((r) => r.outcome).filter((o) => o !== "T");
  let best = 0;
  let run = 0;
  sides.forEach((o, i) => {
    run = i > 0 && sides[i - 1] === o ? run + 1 : 1;
    best = Math.max(best, run);
  });
  const last = sides[sides.length - 1];
  return (
    <>
      <Chip
        dot={last === "P" ? "bg-[#1f6ee8]" : last === "B" ? "bg-[#dd2a33]" : undefined}
        label="Sequência atual"
        value={last ? `${run}x ${last === "P" ? "Player" : "Banker"}` : "—"}
      />
      <Chip label="Maior sequência" value={best ? `${best}x` : "—"} />
    </>
  );
}

function SlashStats({ rounds }: { rounds: ScoredRound[] }) {
  const cells = useMemo(
    () =>
      derivedRoadCells(
        rounds.map((r) => r.outcome),
        3,
      ),
    [rounds],
  );
  const repeat = cells.filter((c) => c.mark === "R").length;
  const total = cells.length;
  return (
    <>
      <Chip dot="bg-[#ef4444]" label="Repete" value={pct(repeat, total)} />
      <Chip dot="bg-[#3b82f6]" label="Quebra" value={pct(total - repeat, total)} />
    </>
  );
}
