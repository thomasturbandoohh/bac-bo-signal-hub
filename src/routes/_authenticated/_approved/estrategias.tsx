import { useMemo, useRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Crown, Grid3x3, Lock, Slash, WifiOff } from "lucide-react";
import { BeadRoad, BigRoadMap, CockroachRoadMap, ROWS } from "@/components/bacbo/StrategyRoads";
import { useMyAccount } from "@/lib/account";
import { formatKz } from "@/lib/plan";
import { checkoutQuery, DEFAULT_CHECKOUT } from "@/lib/checkout";
import { stableStart } from "@/lib/stable-window";
import { mergeRounds } from "@/lib/live-table";
import { tableHistoryQuery } from "@/lib/queries";
import { useRobot } from "@/lib/robot-context";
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
  const { profile, isAdmin } = useMyAccount();
  // Roadmap e histórico são só para o Pro (o admin entra sempre).
  if (!isAdmin && profile.plan !== "pro") return <ProOnly />;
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
          <div className="space-y-3 sm:space-y-3.5 lg:grid lg:grid-cols-2 lg:gap-4 lg:space-y-0">
            <Card icon={<Grid3x3 className="h-4 w-4" />} title="Histórico da mesa">
              <BeadRoad rounds={rounds} highlights={null} />
              <Legend />
            </Card>

            <Card icon={<Activity className="h-4 w-4" />} title="Roadmap">
              <BigRoadMap rounds={rounds} highlights={null} />
              <Legend road />
            </Card>
          </div>

          <Card icon={<Slash className="h-4 w-4" />} title="Palitinhos">
            <CockroachRoadMap rounds={rounds} />
            <SlashLegend />
          </Card>
        </>
      )}

      <p className="px-2 text-center text-[0.6875rem] leading-relaxed text-muted-foreground/80">
        Tudo aqui é histórico observado na mesa e não garante o resultado das próximas rodadas.
      </p>
    </div>
  );
}

function ProOnly() {
  const price = (useQuery(checkoutQuery).data ?? DEFAULT_CHECKOUT).price_kz;
  return (
    <div className="flex min-h-[calc(100dvh-11rem)] flex-col gap-3 sm:gap-3.5">
      <header className="pt-1">
        <h1 className="font-display text-xl font-black tracking-tight sm:text-2xl">Estratégias</h1>
        <p className="text-xs font-semibold text-muted-foreground">Histórico da mesa e roadmap</p>
      </header>
      <div className="flex flex-1 items-center justify-center pb-10">
        <section className="glass-premium relative mx-auto flex w-full max-w-md flex-col items-center overflow-hidden rounded-xl px-5 py-10 text-center">
          <div
            aria-hidden="true"
            className="absolute -top-20 left-1/2 h-44 w-44 -translate-x-1/2 rounded-full bg-tie/20 blur-3xl"
          />
          <span className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-tie/40 bg-tie/10 text-tie-glow">
            <Lock className="h-5 w-5" />
          </span>
          <h2 className="relative mt-3 font-display text-base font-black">Exclusivo do Pro</h2>
          <p className="relative mt-1 max-w-[270px] text-xs text-muted-foreground">
            O histórico da mesa e o roadmap ao vivo estão disponíveis só para membros Pro.
          </p>
          <Link
            to="/plano"
            className="relative mt-5 flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-tie-glow to-tie px-6 font-display text-sm font-black uppercase tracking-wider text-background shadow-[0_12px_30px_-12px_var(--tie)]"
          >
            <Crown className="h-4 w-4" /> Ativar Pro · {formatKz(price)}
          </Link>
        </section>
      </div>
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

function SlashLegend() {
  const slash = (cls: string) => (
    <span className={cn("h-[2.5px] w-3 -rotate-[55deg] rounded-full", cls)} />
  );
  return (
    <div className="mt-2 flex items-center justify-center gap-3.5 text-[0.625rem] font-bold text-muted-foreground">
      <span className="flex items-center gap-1">{slash("bg-[#ef4444]")} Repete</span>
      <span className="flex items-center gap-1">{slash("bg-[#3b82f6]")} Quebra</span>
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
        {dot(road ? "border-[#3b82f6]" : "bg-[#1f6ee8]")} Player
      </span>
      <span className="flex items-center gap-1">
        {dot(road ? "border-[#ef4444]" : "bg-[#dd2a33]")} Banker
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
