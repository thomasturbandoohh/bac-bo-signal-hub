import { useMemo, useState, type ReactNode } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Bot,
  Equal,
  Flame,
  Grid3x3,
  Hash,
  ListFilter,
  Radar,
  Trophy,
  Waves,
  WifiOff,
  X,
} from "lucide-react";
import { BeadRoad, BigRoadMap } from "@/components/bacbo/StrategyRoads";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useRobot } from "@/lib/robot-context";
import {
  STRATEGY_WINDOW,
  findStrategyPatterns,
  highlightMap,
  paying,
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
const SHORT_LABEL: Record<PatternCategory, string> = {
  robo: "Robô",
  sequencias: "Cores",
  numeros: "Números",
  empates: "Empates",
};
const pct = (x: number) => Math.round(x * 100);
const NO_ROUNDS: ReturnType<typeof useRobot>["historyRounds"] = [];
const CATEGORY_ICON: Record<PatternCategory, typeof Bot> = {
  robo: Bot,
  sequencias: Waves,
  numeros: Hash,
  empates: Equal,
};

function StrategiesPage() {
  const { historyRounds, rounds: liveRounds, signal, phase, liveEnabled, tableError } = useRobot();
  // Only show the table while the live API is on and sending fresh rounds.
  const online = liveEnabled && !tableError && liveRounds.length > 0;
  const history = online
    ? historyRounds.length >= liveRounds.length
      ? historyRounds
      : liveRounds
    : NO_ROUNDS;
  const rounds = useMemo(() => history.slice(-STRATEGY_WINDOW), [history]);
  const patterns = useMemo(() => findStrategyPatterns(history), [history]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const selected = online ? (patterns.find((p) => p.id === selectedId) ?? null) : null;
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
            Últimas {STRATEGY_WINDOW} rodadas da mesa
          </p>
        </div>
        <LiveBadge live={online} />
      </header>

      {!online ? (
        <Offline />
      ) : (
        <>
          {/* Filter, centered, shared by both boards. */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="glass-premium flex min-h-[44px] items-center gap-2 rounded-2xl px-5 text-sm font-extrabold text-white transition-transform active:scale-[0.97]"
            >
              <ListFilter className="h-4 w-4 text-tie-glow" />
              Filtrar padrão
            </button>
            {selected ? (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="flex min-h-[32px] items-center gap-1.5 rounded-full bg-tie/20 px-3 text-xs font-bold text-tie-glow ring-1 ring-tie/40"
                aria-label={`Limpar filtro ${selected.name}`}
              >
                {selected.name}
                <X className="h-3.5 w-3.5" />
              </button>
            ) : signalPattern ? (
              <button
                type="button"
                onClick={() => pick(signalPattern.id)}
                className="flex min-h-[32px] items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-bold text-white/85 ring-1 ring-white/10"
              >
                <Radar className="h-3.5 w-3.5 text-success" />
                Sinal agora: {signalPattern.name}
              </button>
            ) : null}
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
            <Card icon={<Grid3x3 className="h-4 w-4" />} title="Histórico da mesa">
              <BeadRoad rounds={rounds} highlights={highlights} />
              <Legend />
            </Card>

            <Card icon={<Activity className="h-4 w-4" />} title="Roadmap">
              <BigRoadMap rounds={rounds} highlights={highlights} />
              <Legend road />
            </Card>
          </div>

          <Ranking patterns={patterns} selectedId={selectedId} onPick={pick} />
        </>
      )}

      <p className="px-2 text-center text-[0.6875rem] leading-relaxed text-muted-foreground/80">
        Tudo aqui é histórico observado nas últimas rodadas. Os padrões ajudam a ler a mesa, mas não
        garantem o resultado das próximas.
      </p>

      <Drawer open={open && online} onOpenChange={setOpen}>
        <DrawerContent className="h-[85vh] max-h-[85vh] border-white/10 bg-[#0f131c]">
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

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="glass-premium rounded-xl p-3 sm:p-4">
      <div className="mb-2.5 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-tie-glow">
          {icon}
        </span>
        <h2 className="font-display text-xs font-black uppercase tracking-[0.16em] text-white">
          {title}
        </h2>
      </div>
      {children}
    </section>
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
  // Patterns on the table right now first, then the ones that showed up the most.
  const list = patterns
    .filter((p) => p.category === tab)
    .sort((a, b) => Number(b.active) - Number(a.active));
  const Icon = CATEGORY_ICON[tab];

  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pb-6">
      <div className="mb-3 grid grid-cols-4 gap-1 rounded-xl bg-white/[0.04] p-1">
        {CATEGORIES.map((c) => {
          const CatIcon = CATEGORY_ICON[c];
          return (
            <button
              key={c}
              type="button"
              onClick={() => setTab(c)}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-lg px-1 py-1.5 text-[0.625rem] font-bold leading-tight transition-colors",
                tab === c ? "bg-white/15 text-white" : "text-white/55 hover:text-white",
              )}
            >
              <CatIcon className="h-4 w-4" />
              {SHORT_LABEL[c]}
            </button>
          );
        })}
      </div>

      <div
        data-vaul-no-drag
        className="-mx-1 min-h-0 overflow-y-auto overscroll-contain px-1 [-webkit-overflow-scrolling:touch]"
      >
        {list.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            O robô ainda não formou padrões nestas rodadas.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {list.map((p) => {
              const count = p.groups.length;
              const isRobot = p.category === "robo";
              const on = selectedId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={count === 0}
                  onClick={() => onPick(p.id)}
                  className={cn(
                    "flex min-h-[112px] flex-col rounded-xl p-3 text-left ring-1 transition-colors disabled:opacity-35",
                    on
                      ? "bg-tie/15 ring-tie/50"
                      : "bg-white/[0.04] ring-white/[0.08] hover:bg-white/[0.08]",
                  )}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span
                      className={cn(
                        "flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.05]",
                        on ? "text-tie-glow" : "text-white/70",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {p.active && (
                      <span className="flex items-center gap-0.5 rounded-full bg-tie/15 px-1.5 py-0.5 text-[0.5625rem] font-extrabold uppercase text-tie-glow">
                        <Flame className="h-2.5 w-2.5" /> Agora
                      </span>
                    )}
                  </span>
                  <span className="mt-2 line-clamp-2 text-[0.8125rem] font-bold leading-snug text-white">
                    {p.name}
                  </span>
                  <span className="mt-auto flex items-end justify-between gap-1 pt-2">
                    <span className="text-[0.625rem] font-semibold text-muted-foreground">
                      {isRobot ? `${p.hits}/${count} green` : `${count}× na mesa`}
                    </span>
                    {isRobot && count > 0 && (
                      <span className="rounded-full bg-success/15 px-1.5 py-0.5 text-[0.625rem] font-black tabular-nums text-success">
                        {pct((p.hits ?? 0) / count)}%
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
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
