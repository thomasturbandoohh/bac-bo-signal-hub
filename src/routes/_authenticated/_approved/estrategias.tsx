import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, Flame, Grid3x3, ListFilter, Radar, Trophy, X } from "lucide-react";
import { BeadRoad, BigRoadMap } from "@/components/bacbo/StrategyRoads";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { CYCLE_LABEL, tableCycle, tieReading } from "@/lib/bacbo-engine";
import { useRobot } from "@/lib/robot-context";
import {
  CATEGORY_LABEL,
  STRATEGY_WINDOW,
  findStrategyPatterns,
  highlightMap,
  paying,
  sideRuns,
  type PatternCategory,
  type PatternResult,
} from "@/lib/strategy-patterns";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_approved/estrategias")({
  head: () => ({
    meta: [
      { title: "Estratégias — Bac Bo Live" },
      {
        name: "description",
        content:
          "Roadmap e histórico da mesa Bac Bo Live com filtro de padrões nas últimas 50 rodadas.",
      },
    ],
  }),
  component: StrategiesPage,
});

const CATEGORIES: PatternCategory[] = ["robo", "sequencias", "numeros", "empates"];
const pct = (x: number) => Math.round(x * 100);

function StrategiesPage() {
  const { historyRounds, rounds: liveRounds, signal, phase } = useRobot();
  const history = historyRounds.length >= liveRounds.length ? historyRounds : liveRounds;
  const rounds = useMemo(() => history.slice(-STRATEGY_WINDOW), [history]);
  const patterns = useMemo(() => findStrategyPatterns(history), [history]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const selected = patterns.find((p) => p.id === selectedId) ?? null;
  const highlights = useMemo(() => (selected ? highlightMap(selected) : null), [selected]);
  const signalPattern =
    phase === "signal" && signal ? patterns.find((p) => p.id === `robo:${signal.pattern}`) : null;

  const pick = (id: string | null) => {
    setSelectedId((cur) => (cur === id ? null : id));
    setOpen(false);
  };

  return (
    <div className="space-y-3 sm:space-y-3.5">
      <header className="flex items-end justify-between gap-3 pt-1">
        <div>
          <h1 className="font-display text-xl font-black tracking-tight sm:text-2xl">
            Estratégias
          </h1>
          <p className="text-xs font-semibold text-muted-foreground">
            Últimas {rounds.length || STRATEGY_WINDOW} rodadas da mesa
          </p>
        </div>
        <LiveBadge live={rounds.length > 0} />
      </header>

      {/* Filter bar, shared by both boards. */}
      <div className="sticky top-2 z-20">
        <div className="glass-premium flex items-center gap-2 rounded-2xl p-1.5">
          <button
            type="button"
            onClick={() => setOpen(true)}
            disabled={!rounds.length}
            className="flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl bg-white/10 px-3 text-xs font-extrabold text-white ring-1 ring-white/15 transition-colors hover:bg-white/15 disabled:opacity-50"
          >
            <ListFilter className="h-4 w-4 text-tie-glow" />
            Filtrar padrão
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {selected ? (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full bg-tie/20 px-3 text-xs font-bold text-tie-glow ring-1 ring-tie/40"
                aria-label={`Limpar filtro ${selected.name}`}
              >
                {selected.name}
                <X className="h-3.5 w-3.5" />
              </button>
            ) : signalPattern ? (
              <button
                type="button"
                onClick={() => pick(signalPattern.id)}
                className="flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-bold text-white/85 ring-1 ring-white/10"
              >
                <Radar className="h-3.5 w-3.5 text-success" />
                Sinal agora: {signalPattern.name}
              </button>
            ) : (
              <span className="truncate pl-1 text-xs font-semibold text-muted-foreground">
                Escolha um padrão para o ver aceso no histórico
              </span>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {selected && (
          <motion.div
            key={selected.id}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <PatternSummary pattern={selected} />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="space-y-3 sm:space-y-3.5 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
        <Card
          icon={<Grid3x3 className="h-4 w-4" />}
          title="Histórico da mesa"
          hint="Total vencedor de cada rodada"
        >
          {rounds.length ? <BeadRoad rounds={rounds} highlights={highlights} /> : <Empty />}
          <Legend />
        </Card>

        <Card
          icon={<Activity className="h-4 w-4" />}
          title="Roadmap"
          hint="Estrada grande · sequências"
        >
          {rounds.length ? <BigRoadMap rounds={rounds} highlights={highlights} /> : <Empty />}
          <Legend road />
        </Card>
      </div>

      <div className="space-y-3 sm:space-y-3.5 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
        <TableReading history={history} rounds={rounds} />
        <Ranking patterns={patterns} selectedId={selectedId} onPick={pick} />
      </div>

      <p className="px-2 text-center text-[0.6875rem] leading-relaxed text-muted-foreground/80">
        Tudo aqui é histórico observado nas últimas rodadas. Os padrões ajudam a ler a mesa, mas não
        garantem o resultado das próximas.
      </p>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="max-h-[85vh] border-white/10 bg-[#0f131c]">
          <DrawerHeader className="pb-2 text-left">
            <DrawerTitle className="font-display text-lg font-black">Padrões</DrawerTitle>
            <DrawerDescription>
              Toque num padrão para o acender no histórico e no roadmap.
            </DrawerDescription>
          </DrawerHeader>
          <PatternPicker patterns={patterns} selectedId={selectedId} onPick={pick} />
        </DrawerContent>
      </Drawer>
    </div>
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
      {live ? "Ao vivo" : "Sem rodadas"}
    </span>
  );
}

function Card({
  icon,
  title,
  hint,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="glass-premium rounded-xl p-3 sm:p-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-tie-glow">
            {icon}
          </span>
          <h2 className="whitespace-nowrap font-display text-xs font-black uppercase tracking-[0.16em] text-white">
            {title}
          </h2>
        </div>
        <span className="hidden text-[0.625rem] font-semibold text-muted-foreground sm:inline">
          {hint}
        </span>
      </div>
      {children}
    </section>
  );
}

function Empty() {
  return (
    <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-white/10 text-xs font-semibold text-muted-foreground">
      As rodadas aparecem aqui quando a mesa estiver ligada.
    </div>
  );
}

function Legend({ road }: { road?: boolean }) {
  const dot = (cls: string) =>
    road ? (
      <span className={cn("h-2.5 w-2.5 rounded-full border-2 bg-transparent", cls)} />
    ) : (
      <span className={cn("h-2.5 w-2.5 rounded-full", cls)} />
    );
  return (
    <div className="mt-2 flex items-center justify-center gap-3.5 text-[0.625rem] font-bold text-muted-foreground">
      <span className="flex items-center gap-1">
        {dot(road ? "border-[#1f6ee8]" : "bg-[#1f6ee8]")} Player
      </span>
      <span className="flex items-center gap-1">
        {dot(road ? "border-[#dd2a33]" : "bg-[#dd2a33]")} Banker
      </span>
      <span className="flex items-center gap-1">
        {road ? (
          <span className="h-[2px] w-3 -rotate-45 rounded-full bg-[#e3a514]" />
        ) : (
          <span className="h-2.5 w-2.5 rounded-full bg-[#e3a514]" />
        )}
        Empate
      </span>
    </div>
  );
}

function PatternSummary({ pattern }: { pattern: PatternResult }) {
  const isRobot = pattern.category === "robo";
  const count = pattern.groups.length;
  return (
    <div className="liquid-glass rounded-xl px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-extrabold">{pattern.name}</h3>
        {pattern.active && (
          <span className="flex items-center gap-1 rounded-full bg-tie/15 px-2 py-0.5 text-[0.625rem] font-bold text-tie-glow">
            <Flame className="h-3 w-3" /> Na mesa agora
          </span>
        )}
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">{pattern.description}</p>
      <p className="mt-1.5 text-xs font-bold text-white/90">
        {count === 0
          ? "Não apareceu nas últimas rodadas."
          : isRobot
            ? `Formou-se ${count} ${count === 1 ? "vez" : "vezes"} · deu green em ${pattern.hits} (${pct((pattern.hits ?? 0) / count)}%)`
            : `Apareceu ${count} ${count === 1 ? "vez" : "vezes"} nas últimas rodadas`}
      </p>
      {isRobot && count > 0 && (
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.625rem] font-semibold text-muted-foreground">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full ring-2 ring-[#f2b61f]" /> onde se formou
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full ring-2 ring-[#16a34a]" /> green
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full ring-2 ring-[#e11d48]" /> red
          </span>
        </p>
      )}
    </div>
  );
}

function PatternPicker({
  patterns,
  selectedId,
  onPick,
}: {
  patterns: PatternResult[];
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  const [tab, setTab] = useState<PatternCategory>("robo");
  const active = patterns.filter((p) => p.active);
  const list = patterns.filter((p) => p.category === tab);

  return (
    <div className="overflow-y-auto px-4 pb-6">
      {active.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 flex items-center gap-1 text-[0.625rem] font-extrabold uppercase tracking-[0.14em] text-tie-glow">
            <Flame className="h-3 w-3" /> Na mesa agora
          </p>
          <div className="flex flex-wrap gap-1.5">
            {active.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onPick(p.id)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition-colors",
                  selectedId === p.id
                    ? "bg-tie/25 text-tie-glow ring-tie/50"
                    : "bg-white/[0.06] text-white ring-white/10 hover:bg-white/10",
                )}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mb-2.5 flex gap-1 overflow-x-auto rounded-xl bg-white/[0.04] p-1 [scrollbar-width:none]">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setTab(c)}
            className={cn(
              "shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors",
              tab === c ? "bg-white/15 text-white" : "text-white/60 hover:text-white",
            )}
          >
            {CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          O robô ainda não formou padrões nestas rodadas.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {list.map((p) => {
            const count = p.groups.length;
            const isRobot = p.category === "robo";
            return (
              <button
                key={p.id}
                type="button"
                disabled={count === 0}
                onClick={() => onPick(p.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left ring-1 transition-colors disabled:opacity-40",
                  selectedId === p.id
                    ? "bg-tie/15 ring-tie/45"
                    : "bg-white/[0.04] ring-white/[0.08] hover:bg-white/[0.08]",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-white">{p.name}</span>
                  <span className="block truncate text-[0.6875rem] text-muted-foreground">
                    {isRobot ? `${p.hits}/${count} green` : p.description}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-black tabular-nums",
                    isRobot ? "bg-success/15 text-success" : "bg-white/10 text-white/85",
                  )}
                >
                  {isRobot ? `${pct((p.hits ?? 0) / Math.max(1, count))}%` : `×${count}`}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TableReading({
  history,
  rounds,
}: {
  history: ReturnType<typeof useRobot>["historyRounds"];
  rounds: ReturnType<typeof useRobot>["historyRounds"];
}) {
  const data = useMemo(() => {
    if (!rounds.length) return null;
    const outcomes = rounds.map((r) => r.outcome);
    const runs = sideRuns(outcomes);
    const cur = runs[runs.length - 1];
    const count = (o: string) => outcomes.filter((x) => x === o).length;
    return {
      cycle: tableCycle(history.map((r) => r.outcome)),
      tie: tieReading(history),
      streak: cur ? { side: cur.side, len: cur.idx.length } : null,
      longest: runs.reduce((m, r) => Math.max(m, r.idx.length), 0),
      p: count("P"),
      b: count("B"),
      t: count("T"),
    };
  }, [history, rounds]);

  return (
    <section aria-label="Leitura da mesa" className="glass-premium rounded-xl p-3 sm:p-4">
      <div className="mb-2.5 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-player-glow">
          <Radar className="h-4 w-4" />
        </span>
        <h2 className="font-display text-xs font-black uppercase tracking-[0.16em] text-white">
          Leitura da mesa
        </h2>
      </div>
      {!data ? (
        <Empty />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Ciclo" value={CYCLE_LABEL[data.cycle.cycle]} />
            <Stat
              label="Sequência atual"
              value={
                data.streak
                  ? `${data.streak.len}× ${data.streak.side === "P" ? "Player" : "Banker"}`
                  : "–"
              }
              tone={data.streak?.side === "P" ? "text-player-glow" : "text-banker-glow"}
            />
            <Stat label="Maior sequência" value={`${data.longest} seguidas`} />
            <Stat
              label="Chance de empate"
              value={`${Math.round(data.tie.probability)}%`}
              tone={data.tie.reinforced ? "text-tie-glow" : undefined}
            />
          </div>
          <Split p={data.p} b={data.b} t={data.t} />
        </>
      )}
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string | undefined }) {
  return (
    <div className="rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/[0.07]">
      <p className="text-[0.625rem] font-bold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className={cn("mt-0.5 truncate text-sm font-extrabold capitalize text-white", tone)}>
        {value}
      </p>
    </div>
  );
}

function Split({ p, b, t }: { p: number; b: number; t: number }) {
  const total = Math.max(1, p + b + t);
  const seg = [
    { n: p, label: "Player", cls: "bg-[#1f6ee8]" },
    { n: t, label: "Empate", cls: "bg-[#e3a514]" },
    { n: b, label: "Banker", cls: "bg-[#dd2a33]" },
  ];
  return (
    <div className="mt-3">
      <div className="flex h-2 overflow-hidden rounded-full bg-white/5">
        {seg.map((s) => (
          <span key={s.label} className={s.cls} style={{ width: `${(s.n / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[0.6875rem] font-bold tabular-nums">
        {seg.map((s) => (
          <span key={s.label} className="text-muted-foreground">
            {s.label} <span className="text-white">{s.n}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Ranking({
  patterns,
  selectedId,
  onPick,
}: {
  patterns: PatternResult[];
  selectedId: string | null;
  onPick: (id: string) => void;
}) {
  const top = patterns
    .filter((p) => p.category === "robo" && (p.entries ?? 0) >= 3)
    .sort((a, b) => paying(b) - paying(a))
    .slice(0, 6);

  return (
    <section
      aria-label="Estratégias que mais pagam"
      className="glass-premium rounded-xl p-3 sm:p-4"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-tie-glow">
            <Trophy className="h-4 w-4" />
          </span>
          <h2 className="font-display text-xs font-black uppercase tracking-[0.16em] text-white">
            Mais pagando
          </h2>
        </div>
        <span className="text-[0.625rem] font-semibold text-muted-foreground">
          Green conta empate
        </span>
      </div>
      {top.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">
          Ainda não há entradas suficientes para comparar os padrões.
        </p>
      ) : (
        <ol className="space-y-1.5">
          {top.map((p, k) => {
            const rate = (p.hits ?? 0) / Math.max(1, p.entries ?? 0);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onPick(p.id)}
                  className={cn(
                    "w-full rounded-xl px-3 py-2 text-left ring-1 transition-colors",
                    selectedId === p.id
                      ? "bg-tie/15 ring-tie/45"
                      : "bg-white/[0.04] ring-white/[0.07] hover:bg-white/[0.08]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="w-4 text-xs font-black text-muted-foreground tabular-nums">
                        {k + 1}
                      </span>
                      <span className="truncate text-sm font-bold text-white">{p.name}</span>
                    </span>
                    <span className="shrink-0 text-xs font-black tabular-nums text-white">
                      {p.hits}/{p.entries}{" "}
                      <span className={rate >= 0.6 ? "text-success" : "text-muted-foreground"}>
                        {pct(rate)}%
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 ml-6 h-1.5 overflow-hidden rounded-full bg-white/5">
                    <span
                      className="block h-full rounded-full bg-gradient-to-r from-player to-success"
                      style={{ width: `${pct(rate)}%` }}
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
