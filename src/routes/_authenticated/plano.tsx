import { useEffect, useState } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Clock,
  Crown,
  ExternalLink,
  Loader2,
  LogOut,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/bacbo/Logo";
import { signOutEverywhere } from "@/lib/auth-helpers";
import { openCheckout } from "@/lib/payments";
import { checkoutQuery, DEFAULT_CHECKOUT, type CheckoutConfig } from "@/lib/checkout";
import { formatKz, planState, PRO_AVAILABLE } from "@/lib/plan";
import { myAccountQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/plano")({
  beforeLoad: async ({ context }) => {
    const { profile, isAdmin } = await context.queryClient.ensureQueryData(
      myAccountQuery(context.user.id),
    );
    if (!profile || profile.status !== "approved") throw redirect({ to: "/auth" });
    return { profile, isAdmin };
  },
  head: () => ({
    meta: [
      { title: "Plano Pro — Bac Bo Live" },
      { name: "description", content: "Ative o Bac Bo Live Pro com acesso vitalício." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const ctx = Route.useRouteContext();
  const { data: account } = useQuery(myAccountQuery(ctx.user.id));
  const profile = account?.profile ?? ctx.profile;
  const isAdmin = account?.isAdmin ?? ctx.isAdmin;
  const plan = planState(profile, isAdmin);
  const cfg = useQuery(checkoutQuery).data ?? DEFAULT_CHECKOUT;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const proStatus = account?.proStatus ?? null;
  const pending = proStatus?.status === "pending";

  // Ao voltar do checkout (ou enquanto o comprovativo está em análise), confirmar o estado.
  useEffect(() => {
    if (plan.isPro) return;
    const key = myAccountQuery(ctx.user.id).queryKey;
    const refresh = () => {
      if (document.visibilityState === "visible")
        void queryClient.invalidateQueries({ queryKey: key });
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    const timer = pending ? window.setInterval(refresh, 15_000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      if (timer) window.clearInterval(timer);
    };
  }, [plan.isPro, pending, queryClient, ctx.user.id]);

  async function logout() {
    await signOutEverywhere(queryClient);
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="relative min-h-screen">
      <div aria-hidden="true" className="bg-ambient pointer-events-none fixed inset-0 z-0" />
      <div className="relative z-10 mx-auto max-w-md space-y-4 px-4 pb-12 pt-4 md:max-w-xl">
        <header className="flex items-center justify-between">
          {plan.hasAccess ? (
            <Link
              to="/perfil"
              aria-label="Voltar"
              className="liquid-glass flex h-10 w-10 items-center justify-center rounded-xl"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
          ) : (
            <span className="h-10 w-10" />
          )}
          <Logo />
          <button
            type="button"
            onClick={logout}
            aria-label="Sair da conta"
            className="liquid-glass flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </header>

        <PlanHero
          cfg={cfg}
          trialDaysLeft={plan.trialDaysLeft}
          onTrial={plan.onTrial}
          isPro={plan.isPro}
        />

        {plan.isPro ? (
          <ProActive />
        ) : !PRO_AVAILABLE ? (
          <ProUnavailable />
        ) : pending ? (
          <UnderReview />
        ) : (
          <OpenCheckout cfg={cfg} rejected={proStatus?.status === "rejected"} />
        )}

        {PRO_AVAILABLE && (
          <p className="flex items-center justify-center gap-1.5 text-center text-[0.6875rem] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Pagamento num checkout seguro; o comprovativo é visto só pelo administrador.
          </p>
        )}
      </div>
    </div>
  );
}

function PlanHero({
  cfg,
  onTrial,
  trialDaysLeft,
  isPro,
}: {
  cfg: CheckoutConfig;
  onTrial: boolean;
  trialDaysLeft: number;
  isPro: boolean;
}) {
  return (
    <section className="glass-premium relative overflow-hidden rounded-2xl p-5">
      <div
        aria-hidden="true"
        className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-tie/25 blur-3xl"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-tie/40 bg-tie/15 px-2.5 py-1 text-[0.625rem] font-black uppercase tracking-[0.18em] text-tie-glow">
            <Crown className="h-3 w-3" /> Plano Pro
          </span>
          <h1 className="mt-3 font-display text-2xl font-black tracking-tight">{cfg.title}</h1>
          <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
            {isPro
              ? "O teu acesso é vitalício."
              : onTrial
                ? `Teste grátis: ${trialDaysLeft} ${trialDaysLeft === 1 ? "dia restante" : "dias restantes"}`
                : "O teu teste grátis terminou."}
          </p>
        </div>
        {(PRO_AVAILABLE || isPro) && (
          <div className="text-right">
            <p className="font-display text-2xl font-black leading-none text-tie-glow tabular-nums">
              {formatKz(cfg.price_kz)}
            </p>
            <p className="mt-1 text-[0.625rem] font-bold uppercase tracking-wider text-muted-foreground">
              {cfg.tagline}
            </p>
          </div>
        )}
      </div>
      <ul className="relative mt-4 grid gap-2 sm:grid-cols-2">
        {cfg.benefits.map((b) => (
          <li
            key={b}
            className="flex items-center gap-2 text-[0.8125rem] font-semibold text-white/90"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            {b}
          </li>
        ))}
      </ul>
    </section>
  );
}

function OpenCheckout({ cfg, rejected }: { cfg: CheckoutConfig; rejected: boolean }) {
  const [opening, setOpening] = useState(false);

  async function open() {
    setOpening(true);
    try {
      await openCheckout();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível abrir o checkout.");
    } finally {
      setOpening(false);
    }
  }

  return (
    <>
      {rejected && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-semibold text-destructive"
        >
          <X className="mt-0.5 h-4 w-4 shrink-0" />O último comprovativo não foi aprovado. Confere o
          valor e os dados e envia de novo.
        </div>
      )}
      <section className="glass-premium space-y-4 rounded-2xl p-5">
        <ol className="space-y-2.5 text-[0.8125rem] font-semibold text-white/90">
          {[
            "Abre o checkout seguro numa nova aba.",
            "Paga por referência ou QR e envia o comprovativo.",
            "Voltas aqui; o Pro ativa assim que o pagamento for confirmado.",
          ].map((t, i) => (
            <li key={t} className="flex items-start gap-2.5">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-tie/15 text-[0.6875rem] font-black text-tie-glow ring-1 ring-tie/40">
                {i + 1}
              </span>
              {t}
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={open}
          disabled={opening}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-tie-glow to-tie font-display text-sm font-black uppercase tracking-wider text-background disabled:opacity-70"
        >
          {opening ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />}
          Ativar o Pro · {formatKz(cfg.price_kz)}
          <ExternalLink className="h-4 w-4" />
        </button>
      </section>
    </>
  );
}

function UnderReview() {
  return (
    <section className="glass-premium flex flex-col items-center rounded-2xl px-5 py-8 text-center">
      <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-tie/15 text-tie-glow ring-1 ring-tie/40">
        <Clock className="h-6 w-6" />
        <span className="absolute -right-1 -top-1 h-3 w-3 animate-pulse rounded-full bg-tie" />
      </span>
      <h2 className="mt-4 font-display text-lg font-black">Comprovativo em análise</h2>
      <p className="mt-1 max-w-[280px] text-xs text-muted-foreground">
        Recebemos o teu comprovativo. O Pro é ativado aqui assim que o pagamento for confirmado.
      </p>
    </section>
  );
}

function ProActive() {
  return (
    <section className="glass-premium flex flex-col items-center rounded-2xl px-5 py-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-success/15 text-success ring-1 ring-success/40">
        <BadgeCheck className="h-7 w-7" />
      </span>
      <h2 className="mt-4 font-display text-lg font-black">Pro ativado</h2>
      <p className="mt-1 text-xs text-muted-foreground">Bem-vindo ao Bac Bo Live Pro.</p>
      <Link
        to="/robos"
        className="mt-4 flex h-11 items-center justify-center rounded-xl bg-gradient-to-b from-tie-glow to-tie px-6 font-display text-sm font-black uppercase tracking-wider text-background"
      >
        Entrar na plataforma
      </Link>
    </section>
  );
}

function ProUnavailable() {
  return (
    <section className="glass-premium flex flex-col items-center rounded-2xl px-5 py-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-tie/15 text-tie-glow ring-1 ring-tie/40">
        <Clock className="h-6 w-6" />
      </span>
      <h2 className="mt-4 font-display text-lg font-black">Pro indisponível de momento</h2>
      <p className="mt-1 max-w-[280px] text-xs text-muted-foreground">
        A subscrição do Pro está temporariamente fechada. Volta em breve.
      </p>
    </section>
  );
}
