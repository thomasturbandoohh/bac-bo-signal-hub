import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  FileCheck2,
  Landmark,
  Loader2,
  Lock,
  LogOut,
  QrCode,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/bacbo/Logo";
import { signOutEverywhere } from "@/lib/auth-helpers";
import { myPaymentQuery, sendPaymentProof, type PaymentMethod } from "@/lib/payments";
import { checkoutQuery, DEFAULT_CHECKOUT, qrSrc, type CheckoutConfig } from "@/lib/checkout";
import { formatKz, planState, PRO_AVAILABLE, proofProblem } from "@/lib/plan";
import { myAccountQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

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
      { name: "description", content: "O teu plano no Bac Bo Live: teste grátis e Pro." },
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
  const payment = useQuery({ ...myPaymentQuery(ctx.user.id), enabled: PRO_AVAILABLE });
  const cfg = useQuery(checkoutQuery).data ?? DEFAULT_CHECKOUT;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const latest = payment.data;
  const pending = latest?.status === "pending";

  // The admin approved the proof: refresh the account so the Pro access opens right away.
  useEffect(() => {
    if (latest?.status === "approved" && !plan.isPro) {
      void queryClient.invalidateQueries({ queryKey: myAccountQuery(ctx.user.id).queryKey });
    }
  }, [latest?.status, plan.isPro, queryClient, ctx.user.id]);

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

        {!plan.hasAccess && <AccessBlocked hadPro={!!profile.trial_used} />}

        <PlanHero
          cfg={cfg}
          proDaysLeft={plan.proDaysLeft}
          trialDaysLeft={plan.trialDaysLeft}
          onTrial={plan.onTrial}
          isPro={plan.isPro}
        />

        {plan.isPro ? (
          <ProActive />
        ) : !PRO_AVAILABLE ? (
          <ProUnavailable />
        ) : pending ? (
          <UnderReview sentAt={latest.created_at} />
        ) : (
          <Checkout cfg={cfg} userId={ctx.user.id} rejected={latest?.status === "rejected"} />
        )}

        {PRO_AVAILABLE && (
          <p className="flex items-center justify-center gap-1.5 text-center text-[0.6875rem] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            Comprovativo guardado em privado e visto só pelo administrador.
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
  proDaysLeft,
}: {
  cfg: CheckoutConfig;
  proDaysLeft: number;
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
              ? proDaysLeft > 0
                ? `Pro ativo: ${proDaysLeft} ${proDaysLeft === 1 ? "dia restante" : "dias restantes"}`
                : "O teu Pro está ativo."
              : onTrial
                ? `Teste grátis: ${trialDaysLeft} ${trialDaysLeft === 1 ? "dia restante" : "dias restantes"}`
                : "Sem plano ativo."}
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

function Checkout({
  cfg,
  userId,
  rejected,
}: {
  cfg: CheckoutConfig;
  userId: string;
  rejected: boolean;
}) {
  const both = cfg.show_reference && cfg.show_qr;
  const [picked, setPicked] = useState<PaymentMethod>("referencia");
  const method: PaymentMethod = both ? picked : cfg.show_qr ? "qr" : "referencia";
  const setMethod = setPicked;
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const problem = proofProblem(f);
    if (problem) {
      toast.error(problem);
      return;
    }
    setFile(f);
  }

  async function send() {
    if (!file) return;
    setSending(true);
    try {
      await sendPaymentProof(userId, method, file, cfg.price_kz);
      toast.success("Comprovativo enviado! Vamos analisar o teu pagamento.");
      await queryClient.invalidateQueries({ queryKey: myPaymentQuery(userId).queryKey });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível enviar.");
    } finally {
      setSending(false);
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

      <Step n={1} title={both ? "Escolhe como pagar" : "Faz o pagamento"}>
        {both && (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Forma de pagamento">
            <MethodCard
              active={method === "referencia"}
              onClick={() => setMethod("referencia")}
              icon={<Landmark className="h-5 w-5" />}
              title="Referência"
              hint="Multicaixa, ATM ou banco"
            />
            <MethodCard
              active={method === "qr"}
              onClick={() => setMethod("qr")}
              icon={<QrCode className="h-5 w-5" />}
              title="QR Code"
              hint="Lê com a app"
            />
          </div>
        )}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={method}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className={both ? "mt-3" : undefined}
          >
            {method === "referencia" ? <ReferenceDetails cfg={cfg} /> : <QrDetails cfg={cfg} />}
          </motion.div>
        </AnimatePresence>
      </Step>

      <Step n={2} title="Envia o comprovativo">
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf,.pdf"
          className="hidden"
          onChange={onPick}
        />
        {file ? (
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
            {preview ? (
              <img src={preview} alt="" className="h-14 w-14 shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-tie-glow">
                <FileCheck2 className="h-6 w-6" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{file.name}</p>
              <p className="text-[0.6875rem] text-muted-foreground">
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFile(null)}
              aria-label="Remover ficheiro"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.03] px-4 py-6 text-center transition-colors hover:border-tie/50 hover:bg-white/[0.05]"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-tie/15 text-tie-glow">
              <Upload className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold">Carregar comprovativo</span>
            <span className="text-[0.6875rem] text-muted-foreground">Foto ou PDF, até 5 MB</span>
          </button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          disabled={!file || sending}
          onClick={send}
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-tie-glow to-tie font-display text-sm font-black uppercase tracking-wider text-background shadow-[0_12px_30px_-12px_var(--tie)] transition-opacity disabled:opacity-40"
        >
          {sending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <BadgeCheck className="h-4 w-4" />
          )}
          {sending ? "A enviar…" : "Enviar e ativar Pro"}
        </motion.button>
        <p className="mt-2 text-center text-[0.6875rem] text-muted-foreground">
          O Pro é liberado assim que confirmarmos o pagamento.
        </p>
      </Step>
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="glass-premium rounded-2xl p-4">
      <h2 className="mb-3 flex items-center gap-2.5 font-display text-sm font-black">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-tie/20 text-[0.6875rem] text-tie-glow ring-1 ring-tie/40">
          {n}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

function MethodCard({
  active,
  onClick,
  icon,
  title,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "relative flex flex-col items-start gap-2 rounded-xl p-3 text-left ring-1 transition-colors",
        active ? "bg-tie/10 ring-tie/60" : "bg-white/[0.04] ring-white/10 hover:bg-white/[0.07]",
      )}
    >
      <span
        className={cn(
          "flex h-9 w-9 items-center justify-center rounded-lg",
          active ? "bg-tie/20 text-tie-glow" : "bg-white/[0.06] text-white/70",
        )}
      >
        {icon}
      </span>
      <span>
        <span className="block text-sm font-black">{title}</span>
        <span className="block text-[0.6875rem] text-muted-foreground">{hint}</span>
      </span>
      <span
        className={cn(
          "absolute right-3 top-3 flex h-4 w-4 items-center justify-center rounded-full ring-1",
          active ? "bg-tie ring-tie" : "ring-white/25",
        )}
      >
        {active && <Check className="h-2.5 w-2.5 text-background" strokeWidth={4} />}
      </span>
    </button>
  );
}

function ReferenceDetails({ cfg }: { cfg: CheckoutConfig }) {
  return (
    <div className="space-y-2">
      <div className="divide-y divide-white/[0.06] rounded-xl bg-black/25 ring-1 ring-white/[0.06]">
        <CopyRow label="Entidade" value={cfg.entity} />
        <CopyRow label="Referência" value={cfg.reference} />
        <CopyRow label="Montante" value={formatKz(cfg.price_kz)} copy={String(cfg.price_kz)} />
      </div>
      <p className="px-1 text-[0.6875rem] leading-relaxed text-muted-foreground">
        No Multicaixa Express, ATM ou app do banco: <b className="text-white/80">Pagamentos</b> →{" "}
        <b className="text-white/80">Pagamento por referência</b>, e usa os dados acima.
      </p>
    </div>
  );
}

function CopyRow({ label, value, copy }: { label: string; value: string; copy?: string }) {
  const [done, setDone] = useState(false);
  async function onCopy() {
    try {
      await navigator.clipboard.writeText(copy ?? value);
      setDone(true);
      window.setTimeout(() => setDone(false), 1500);
    } catch {
      toast.error("Não foi possível copiar.");
    }
  }
  return (
    <div className="flex items-center gap-3 px-3.5 py-3">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <span className="ml-auto font-display text-base font-black tracking-wide tabular-nums">
        {value}
      </span>
      <button
        type="button"
        onClick={onCopy}
        aria-label={`Copiar ${label}`}
        className={cn(
          "flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
          done ? "bg-success/15 text-success" : "bg-white/[0.06] text-white/70 hover:text-white",
        )}
      >
        {done ? <Check className="h-4 w-4" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}

function QrDetails({ cfg }: { cfg: CheckoutConfig }) {
  const PAYMENT_QR = qrSrc(cfg);
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl bg-black/25 ring-1 ring-white/[0.06]">
        <div className="flex items-center justify-between px-4 pt-3.5">
          <span className="text-[0.625rem] font-black uppercase tracking-[0.18em] text-tie-glow">
            Escanear para pagar
          </span>
          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[0.625rem] font-bold text-white/70">
            PayPay
          </span>
        </div>
        <div className="flex justify-center px-4 py-4">
          <div className="rounded-[1.25rem] bg-white p-2.5 shadow-[0_22px_45px_-22px_rgba(0,0,0,0.95)] ring-1 ring-tie/30">
            <img
              src={PAYMENT_QR}
              alt="QR code PayPay para pagar o Pro"
              width={224}
              height={224}
              className="block h-56 w-56 [image-rendering:pixelated]"
            />
          </div>
        </div>
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {cfg.holder && (
            <div className="flex items-center justify-between px-4 py-2.5 text-xs">
              <span className="text-muted-foreground">Titular</span>
              <span className="font-bold">{cfg.holder}</span>
            </div>
          )}
          {cfg.account && (
            <div className="flex items-center justify-between px-4 py-2.5 text-xs">
              <span className="text-muted-foreground">Conta</span>
              <span className="font-bold tabular-nums">{cfg.account}</span>
            </div>
          )}
          <div className="flex items-center justify-between px-4 py-2.5 text-xs">
            <span className="text-muted-foreground">Montante</span>
            <span className="font-display text-sm font-black text-tie-glow">
              {formatKz(cfg.price_kz)}
            </span>
          </div>
        </div>
      </div>
      <a
        href={PAYMENT_QR}
        download="bac-bo-live-pagamento-qr.png"
        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/[0.06] text-xs font-bold ring-1 ring-white/10 transition-colors hover:bg-white/[0.1]"
      >
        <Download className="h-4 w-4" /> Guardar QR na galeria
      </a>
      <ol className="space-y-1 px-1 text-[0.6875rem] leading-relaxed text-muted-foreground">
        <li>
          1. Abre a app <b className="text-white/80">PayPay</b> e escolhe ler QR.
        </li>
        <li>2. A pagar neste telemóvel? Guarda o QR e carrega-o da galeria.</li>
        <li>
          3. Confirma o titular e paga <b className="text-white/80">{formatKz(cfg.price_kz)}</b>.
        </li>
      </ol>
    </div>
  );
}

function UnderReview({ sentAt }: { sentAt: string }) {
  return (
    <section className="glass-premium flex flex-col items-center rounded-2xl px-5 py-8 text-center">
      <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-tie/15 text-tie-glow ring-1 ring-tie/40">
        <Clock className="h-6 w-6" />
        <span className="absolute -right-1 -top-1 h-3 w-3 animate-pulse rounded-full bg-tie" />
      </span>
      <h2 className="mt-4 font-display text-lg font-black">Comprovativo em análise</h2>
      <p className="mt-1 max-w-[280px] text-xs text-muted-foreground">
        Recebemos o teu comprovativo em{" "}
        {new Date(sentAt).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" })}. O
        Pro é ativado aqui assim que o pagamento for confirmado.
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

/** Aparece sozinho quando o teste grátis (ou o Pro) acabou: explica porque o acesso parou. */
function AccessBlocked({ hadPro }: { hadPro: boolean }) {
  return (
    <section
      role="alert"
      className="relative overflow-hidden rounded-2xl border border-destructive/30 bg-destructive/10 px-5 py-6 text-center"
    >
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/15 text-destructive ring-1 ring-destructive/30">
        <Lock className="h-5 w-5" />
      </span>
      <h2 className="mt-3 font-display text-lg font-black">Acesso bloqueado</h2>
      <p className="mx-auto mt-1 max-w-[300px] text-xs text-white/80">
        {hadPro
          ? "O teu plano Pro terminou e o acesso à plataforma foi bloqueado. Fala com o administrador para renovar o Pro."
          : "Os teus 7 dias grátis terminaram e o acesso à plataforma foi bloqueado por não teres ativado o plano Pro. Fala com o administrador para ativar."}
      </p>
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
