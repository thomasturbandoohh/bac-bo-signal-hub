import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Radio,
  RotateCw,
  ArrowLeft,
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  ExternalLink,
  ImageUp,
  Inbox,
  Palette,
  KeyRound,
  Loader2,
  Power,
  RotateCcw,
  Trash2,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteUserAccount } from "@/lib/admin.functions";
import { connectLiveTable } from "@/lib/live-table.functions";
import { liveTableQuery } from "@/lib/queries";
import { Avatar } from "@/components/bacbo/Avatar";
import { allProfilesQuery, proGrantsQuery, settingsQuery, type Profile } from "@/lib/queries";
import { setProGrant } from "@/lib/pro.functions";
import { isProActive, proDaysLeft, type ProAction, type ProGrant, type ProGrants } from "@/lib/pro";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { allPaymentsQuery, proofUrl, reviewPayment, type PaymentRequest } from "@/lib/payments";
import { formatKz, planState, PRO_AVAILABLE } from "@/lib/plan";
import { useRobot } from "@/lib/robot-context";
import { feedErrorMessage } from "@/lib/live-table";
import { PROVIDER_LIST, type ProviderId } from "@/lib/providers";
import { cn } from "@/lib/utils";

type Status = Database["public"]["Enums"]["account_status"];

export const Route = createFileRoute("/_authenticated/_approved/admin")({
  beforeLoad: ({ context }) => {
    if (!context.isAdmin) throw redirect({ to: "/robos" });
  },
  head: () => ({
    meta: [
      { title: "Painel Admin — Bac Bo Live" },
      {
        name: "description",
        content: "Gerencie cadastros, acessos e calibragem do robô Bac Bo Live.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type Tab = "pending" | "payments" | "users" | "robot";

function AdminPage() {
  const { profile: me } = Route.useRouteContext();
  const [tab, setTab] = useState<Tab>("pending");
  const { data: profiles = [], isLoading } = useQuery(allProfilesQuery);
  const queryClient = useQueryClient();

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: Status }) => {
      const { error } = await supabase.from("profiles").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, { status }) => {
      const msg: Record<Status, string> = {
        approved: "Acesso liberado",
        rejected: "Cadastro recusado",
        blocked: "Acesso bloqueado",
        pending: "Movido para pendentes",
      };
      toast.success(msg[status]);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: allProfilesQuery.queryKey }),
  });

  const deleteFn = useServerFn(deleteUserAccount);
  const [toDelete, setToDelete] = useState<Profile | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { userId: id } }),
    onSuccess: (result) => {
      if (!result.ok) {
        setDeleteError(result.error);
        return;
      }
      setToDelete(null);
      toast.success("Cadastro excluído");
      void queryClient.invalidateQueries({ queryKey: allProfilesQuery.queryKey });
    },
    onError: () =>
      setDeleteError(
        "Não foi possível concluir a exclusão. Verifique sua sessão e conexão e tente novamente.",
      ),
  });

  const { data: payments = [], isLoading: paymentsLoading } = useQuery({
    ...allPaymentsQuery,
    enabled: PRO_AVAILABLE,
  });
  const { data: proGrants, error: proError } = useQuery(proGrantsQuery);
  const pendingPayments = payments.filter((p) => p.status === "pending").length;
  const [selected, setSelected] = useState<Profile | null>(null);
  const pending = profiles.filter((p) => p.status === "pending");
  const others = profiles.filter((p) => p.status !== "pending");

  const tabs = [
    ["pending", "Pendentes"],
    ["payments", "Pagamentos"],
    ["users", "Usuários"],
    ["robot", "Robô"],
  ] as const;

  return (
    <div className="mx-auto space-y-3 pt-2 sm:space-y-4 lg:max-w-3xl">
      <header className="flex items-center gap-3">
        <Link
          to="/perfil"
          aria-label="Voltar"
          className="liquid-glass flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate font-display text-lg font-bold tracking-tight sm:text-xl">
            Painel do Administrador
          </h1>
          <p className="text-xs text-muted-foreground">Acessos e robô</p>
        </div>
      </header>

      <div className="liquid-glass grid grid-cols-4 gap-1 rounded-2xl p-1">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className="relative rounded-xl px-1 py-2 text-xs font-semibold sm:py-2.5 sm:text-sm"
          >
            {tab === k && (
              <motion.span
                layoutId="admin-tab"
                className="absolute inset-0 rounded-xl bg-secondary ring-1 ring-border"
              />
            )}
            <span
              className={cn(
                "relative block truncate",
                tab === k ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {label}
            </span>
            {k === "pending" && pending.length > 0 && (
              <span className="absolute -right-0.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-tie px-1 text-[0.625rem] font-bold text-background">
                {pending.length}
              </span>
            )}
            {k === "payments" && pendingPayments > 0 && (
              <span className="absolute -right-0.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-tie px-1 text-[0.625rem] font-bold text-background">
                {pendingPayments}
              </span>
            )}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
        >
          {tab === "pending" && (
            <List loading={isLoading} empty="Nenhum cadastro aguardando aprovação.">
              {pending.map((p) => (
                <UserRow key={p.id} p={p}>
                  <IconBtn
                    tone="success"
                    label="Aprovar"
                    onClick={() => setStatus.mutate({ id: p.id, status: "approved" })}
                  >
                    <Check className="h-4 w-4" />
                  </IconBtn>
                  <IconBtn
                    tone="danger"
                    label="Recusar"
                    onClick={() => setStatus.mutate({ id: p.id, status: "rejected" })}
                  >
                    <X className="h-4 w-4" />
                  </IconBtn>
                  <IconBtn tone="muted" label="Excluir" onClick={() => setToDelete(p)}>
                    <Trash2 className="h-4 w-4" />
                  </IconBtn>
                </UserRow>
              ))}
            </List>
          )}
          {tab === "payments" && (
            <PaymentsInbox payments={payments} profiles={profiles} loading={paymentsLoading} />
          )}
          {tab === "users" && (
            <List loading={isLoading} empty="Nenhum usuário ainda.">
              {others.map((p) => (
                <UserRow
                  key={p.id}
                  p={p}
                  badge={p.status}
                  pro={isProActive(proGrants?.[p.id])}
                  onOpen={() => setSelected(p)}
                >
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </UserRow>
              ))}
            </List>
          )}
          {tab === "robot" && <RobotControls />}
        </motion.div>
      </AnimatePresence>

      <UserCard
        p={selected}
        isMe={selected?.id === me.id}
        pro={selected ? (proGrants?.[selected.id] ?? null) : null}
        proKnown={!!proGrants}
        proError={proError instanceof Error ? proError.message : null}
        onClose={() => setSelected(null)}
        onStatus={(status) => selected && setStatus.mutate({ id: selected.id, status })}
        onDelete={() => {
          if (!selected) return;
          setToDelete(selected);
          setSelected(null);
        }}
      />

      <AlertDialog
        open={!!toDelete}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) {
            setToDelete(null);
            setDeleteError(null);
          }
        }}
      >
        <AlertDialogContent className="max-w-[calc(100vw-2rem)] rounded-2xl sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir cadastro?</AlertDialogTitle>
            <AlertDialogDescription>
              A conta de {toDelete?.name || toDelete?.email} será apagada de vez.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p role="alert" className="text-sm text-destructive">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={remove.isPending}
              onClick={(event) => {
                event.preventDefault();
                setDeleteError(null);
                if (toDelete) remove.mutate(toDelete.id);
              }}
            >
              {remove.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function List({
  loading,
  empty,
  children,
}: {
  loading: boolean;
  empty: string;
  children: ReactNode[];
}) {
  if (loading) return <div className="liquid-glass h-24 animate-pulse rounded-2xl" />;
  if (children.length === 0)
    return (
      <div className="liquid-glass rounded-2xl p-8 text-center">
        <Users className="mx-auto h-6 w-6 text-muted-foreground" />
        <p className="mt-2 text-sm text-muted-foreground">{empty}</p>
      </div>
    );
  return <ul className="space-y-2">{children}</ul>;
}

const BADGE: Record<Status, string> = {
  approved: "border-success/30 bg-success/10 text-success",
  pending: "border-tie/30 bg-tie/10 text-tie",
  rejected: "border-destructive/30 bg-destructive/10 text-destructive",
  blocked: "border-destructive/30 bg-destructive/10 text-destructive",
};
const BADGE_LABEL: Record<Status, string> = {
  approved: "Ativo",
  pending: "Pendente",
  rejected: "Recusado",
  blocked: "Bloqueado",
};

function UserRow({
  p,
  badge,
  pro,
  onOpen,
  children,
}: {
  p: Profile;
  badge?: Status;
  pro?: boolean;
  onOpen?: () => void;
  children: ReactNode;
}) {
  const body = (
    <>
      <Avatar
        value={p.avatar_url}
        name={p.name}
        className="h-9 w-9 shrink-0 sm:h-10 sm:w-10"
        textClass="text-sm"
      />
      <div className="min-w-0 flex-1 text-left">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold sm:text-base">{p.name || "Sem nome"}</p>
          {badge && (
            <span
              className={cn(
                "shrink-0 rounded-full border px-2 py-0.5 text-[0.625rem] font-bold uppercase",
                BADGE[badge],
              )}
            >
              {BADGE_LABEL[badge]}
            </span>
          )}
          {pro && (
            <span className="shrink-0 rounded-full border border-tie/30 bg-tie/10 px-2 py-0.5 text-[0.625rem] font-bold uppercase text-tie-glow">
              Pro
            </span>
          )}
        </div>
        <p className="truncate text-xs text-muted-foreground">{p.email}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </>
  );
  return (
    <motion.li layout className="liquid-glass rounded-2xl">
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Ver ${p.name || p.email}`}
          className="flex w-full items-center gap-2.5 rounded-2xl p-2.5 transition-colors hover:bg-white/[0.04] sm:gap-3 sm:p-3"
        >
          {body}
        </button>
      ) : (
        <div className="flex items-center gap-2.5 p-2.5 sm:gap-3 sm:p-3">{body}</div>
      )}
    </motion.li>
  );
}

const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("pt-PT", { dateStyle: "medium" }) : "—";

/** Card centrado com os dados do usuário; o admin ativa ou retira o Pro à mão. */
function UserCard({
  p,
  isMe,
  pro,
  proKnown,
  proError,
  onClose,
  onStatus,
  onDelete,
}: {
  p: Profile | null;
  isMe: boolean;
  pro: ProGrant | null;
  proKnown: boolean;
  proError: string | null;
  onClose: () => void;
  onStatus: (s: Status) => void;
  onDelete: () => void;
}) {
  const queryClient = useQueryClient();
  const setPro = useServerFn(setProGrant);
  const change = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: ProAction }) => {
      const r = await setPro({ data: { userId: id, action } });
      if (!r.ok) throw new Error(r.error);
      return r;
    },
    // Pára qualquer leitura da lista que já estava a caminho: ela traria o estado de antes do clique.
    onMutate: () => queryClient.cancelQueries({ queryKey: proGrantsQuery.queryKey }),
    onSuccess: (r, { action }) => {
      // O card muda logo com a data que o servidor acabou de gravar, sem segundo clique.
      queryClient.setQueryData(proGrantsQuery.queryKey, (old: ProGrants | undefined) => ({
        ...old,
        ...r.grants,
        [r.userId]: { until: r.until },
      }));
      toast.success(
        action === "deactivate"
          ? "Pro desativado"
          : action === "renew"
            ? "Pro renovado por mais 30 dias"
            : "Pro ativado por 30 dias: o usuário já tem as Estratégias",
      );
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao guardar."),
  });
  if (!p) return <Dialog open={false} />;

  const isPro = isProActive(pro);
  const plan = planState({ ...p, pro_until: pro?.until ?? null, trial_used: !!pro }, false);
  const daysLeft = proDaysLeft(pro);
  const planLabel = isPro ? "Pro" : plan.onTrial ? "Free · teste grátis" : "Free · bloqueado";
  const planNote = isPro
    ? `Até ${fmtDate(new Date(pro!.until).toISOString())} · ${daysLeft} ${daysLeft === 1 ? "dia restante" : "dias restantes"}`
    : pro
      ? `Pro terminou em ${fmtDate(new Date(pro.until).toISOString())}`
      : plan.onTrial
        ? `${plan.trialDaysLeft} ${plan.trialDaysLeft === 1 ? "dia restante" : "dias restantes"} de teste`
        : "Teste grátis terminado";
  const busy = change.isPending ? change.variables?.action : null;

  return (
    <Dialog open onOpenChange={(open) => !open && !change.isPending && onClose()}>
      <DialogContent className="max-w-[calc(100vw-2rem)] gap-0 overflow-hidden rounded-3xl border-white/10 bg-[#0d111a] p-0 sm:max-w-sm">
        <div className="relative flex flex-col items-center px-5 pb-4 pt-7 text-center">
          <div
            aria-hidden="true"
            className={cn(
              "absolute -top-20 h-40 w-40 rounded-full blur-3xl",
              isPro ? "bg-tie/30" : "bg-player/20",
            )}
          />
          <Avatar
            value={p.avatar_url}
            name={p.name}
            className="relative h-16 w-16"
            textClass="text-xl"
          />
          <DialogTitle className="relative mt-3 font-display text-lg font-black">
            {p.name || "Sem nome"}
          </DialogTitle>
          <DialogDescription className="relative truncate text-xs">{p.email}</DialogDescription>
        </div>

        <dl className="mx-5 divide-y divide-white/[0.07] rounded-2xl border border-white/10 bg-white/[0.03] text-sm">
          <div className="flex items-center justify-between gap-3 px-3.5 py-3">
            <dt className="text-muted-foreground">Plano</dt>
            <dd className="text-right">
              {!proKnown ? (
                <span className="text-xs text-muted-foreground">{proError ?? "A verificar…"}</span>
              ) : (
                <>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-black uppercase",
                      isPro
                        ? "border-tie/40 bg-tie/15 text-tie-glow"
                        : "border-white/15 bg-white/[0.06] text-white/80",
                    )}
                  >
                    {isPro && <Crown className="h-3 w-3" />}
                    {planLabel}
                  </span>
                  <p className="mt-1 text-[0.6875rem] text-muted-foreground">{planNote}</p>
                </>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 px-3.5 py-3">
            <dt className="text-muted-foreground">Conta</dt>
            <dd>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[0.625rem] font-bold uppercase",
                  BADGE[p.status],
                )}
              >
                {BADGE_LABEL[p.status]}
              </span>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 px-3.5 py-3">
            <dt className="text-muted-foreground">Cadastro</dt>
            <dd className="font-semibold">{fmtDate(p.created_at)}</dd>
          </div>
          <div className="flex items-center justify-between gap-3 px-3.5 py-3">
            <dt className="text-muted-foreground">Estratégias</dt>
            <dd className={cn("font-semibold", isPro ? "text-success" : "text-muted-foreground")}>
              {isPro ? "Liberado" : "Bloqueado"}
            </dd>
          </div>
        </dl>

        <div className="space-y-2 p-5">
          {proKnown && !isPro && (
            <button
              type="button"
              disabled={change.isPending}
              onClick={() => change.mutate({ id: p.id, action: "activate" })}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-tie-glow to-tie font-display text-sm font-black uppercase tracking-wider text-background disabled:opacity-70"
            >
              {busy === "activate" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Crown className="h-4 w-4" />
              )}
              Ativar Pro · 30 dias
            </button>
          )}
          {proKnown && isPro && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={change.isPending}
                onClick={() => change.mutate({ id: p.id, action: "renew" })}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-tie-glow to-tie font-display text-xs font-black uppercase tracking-wider text-background disabled:opacity-70"
              >
                {busy === "renew" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Crown className="h-4 w-4" />
                )}
                +30 dias
              </button>
              <button
                type="button"
                disabled={change.isPending}
                onClick={() => change.mutate({ id: p.id, action: "deactivate" })}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] font-display text-xs font-black uppercase tracking-wider text-white/85 disabled:opacity-70"
              >
                {busy === "deactivate" && <Loader2 className="h-4 w-4 animate-spin" />}
                Desativar Pro
              </button>
            </div>
          )}
          {!isMe && (
            <div className="grid grid-cols-2 gap-2">
              {p.status === "approved" ? (
                <IconBtn tone="danger" label="Bloquear" onClick={() => onStatus("blocked")}>
                  <Ban className="h-4 w-4" />
                </IconBtn>
              ) : (
                <IconBtn tone="success" label="Reativar" onClick={() => onStatus("approved")}>
                  <RotateCcw className="h-4 w-4" />
                </IconBtn>
              )}
              <IconBtn tone="muted" label="Excluir" onClick={onDelete}>
                <Trash2 className="h-4 w-4" />
              </IconBtn>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function IconBtn({
  tone,
  label,
  onClick,
  children,
}: {
  tone: "success" | "danger" | "muted";
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "flex h-9 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold sm:h-10 sm:px-3",
        tone === "success" && "border-success/30 bg-success/10 text-success",
        tone === "danger" && "border-destructive/30 bg-destructive/10 text-destructive",
        tone === "muted" &&
          "border-border bg-secondary text-muted-foreground hover:text-destructive",
      )}
    >
      {children}
      <span className="hidden sm:inline">{label}</span>
    </motion.button>
  );
}

function RobotControls() {
  const robot = useRobot();

  return (
    <div className="space-y-3">
      {/* Robô Principal: ligar e desligar operações e sinais */}
      <div className="liquid-glass flex items-center gap-3 rounded-2xl p-4 sm:p-5">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors",
            robot.running
              ? "border-success/30 bg-success/10 text-success"
              : "border-white/10 bg-white/5 text-muted-foreground",
          )}
        >
          <Power className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm sm:text-base text-foreground">
            {robot.running ? "Robô Ligado" : "Robô Desligado"}
          </p>
          <p className="text-xs text-muted-foreground">
            {robot.running
              ? "Sinais, leituras e histórico ativos para os usuários."
              : "Pausar o robô para os sinais e o histórico."}
          </p>
        </div>
        <Switch
          checked={robot.running}
          disabled={robot.toggling}
          aria-label={robot.running ? "Desligar robô" : "Ligar robô"}
          onCheckedChange={() => robot.toggle()}
        />
      </div>

      {/* Modo Manutenção separado */}
      <div className="liquid-glass flex items-center gap-3 rounded-2xl p-4 sm:p-5">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors",
            robot.maintenance
              ? "border-tie/40 bg-tie/10 text-tie"
              : "border-white/10 bg-white/5 text-muted-foreground",
          )}
        >
          <Wrench className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm sm:text-base text-foreground">
            {robot.maintenance ? "Modo Manutenção Ativo" : "Modo Manutenção Desligado"}
          </p>
          <p className="text-xs text-muted-foreground">
            {robot.maintenance
              ? "O sistema está em manutenção e pausado para todos os usuários."
              : "Pausa tudo (robô, leituras e sinais) para todos os usuários."}
          </p>
        </div>
        <Switch
          checked={robot.maintenance}
          disabled={robot.maintenanceToggling}
          aria-label={robot.maintenance ? "Desativar modo manutenção" : "Ativar modo manutenção"}
          onCheckedChange={() => robot.toggleMaintenance()}
        />
      </div>

      {/* Gestão e Conexão da API da Mesa */}
      <FeedStatus />
    </div>
  );
}

function FeedStatus() {
  const queryClient = useQueryClient();
  const robot = useRobot();
  const { liveEnabled, apiPaused, apiToggling, toggleApiPause } = robot;
  const { data, isError, refetch } = useQuery({ ...liveTableQuery, enabled: liveEnabled });
  const feed = data?.feed;
  const errorMsg = feedErrorMessage(feed?.lastError);
  const connected = !!feed?.lastSuccessAt && !feed?.lastError && !apiPaused;
  const [provider, setProvider] = useState<ProviderId>("lynxmetrics");
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const connect = useServerFn(connectLiveTable);
  const selected = PROVIDER_LIST.find((p) => p.id === provider) ?? PROVIDER_LIST[0]!;

  async function onConnect(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const trimmed = key.trim();
    if (trimmed.length < 8) {
      setLocalError("A chave parece muito curta. Verifica se copiaste bem.");
      return;
    }
    setSaving(true);
    try {
      const res = await connect({ data: { key: trimmed, provider } });
      if (!res.ok) {
        const msg = feedErrorMessage(res.error) ?? "Não foi possível conectar a chave.";
        setLocalError(msg);
        toast.error(msg);
        return;
      }
      setKey("");
      toast.success("Mesa conectada! A receber resultados.");
      void queryClient.invalidateQueries({ queryKey: liveTableQuery.queryKey });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao conectar.";
      setLocalError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function onReconnect() {
    setReconnecting(true);
    try {
      await queryClient.invalidateQueries({ queryKey: liveTableQuery.queryKey });
      await refetch();
      toast.success("Reconexão com a mesa solicitada!");
    } catch {
      toast.error("Erro ao tentar reconectar à mesa.");
    } finally {
      setReconnecting(false);
    }
  }

  return (
    <div className="liquid-glass space-y-4 rounded-2xl p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors",
            connected
              ? "border-success/30 bg-success/10 text-success"
              : apiPaused
                ? "border-tie/30 bg-tie/10 text-tie"
                : "border-destructive/30 bg-destructive/10 text-destructive",
          )}
        >
          <Radio className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm sm:text-base text-foreground">API da Mesa</p>
          <p className="text-xs text-muted-foreground">
            {apiPaused
              ? "API da mesa desligada/pausada manualmente."
              : connected
                ? "Mesa conectada e recebendo dados ao vivo."
                : errorMsg ||
                  (isError
                    ? "Erro ao ler o estado da mesa."
                    : "Cole a chave do provedor para conectar.")}
          </p>
        </div>
      </div>

      {connected && (
        <div className="pt-1">
          <button
            type="button"
            disabled={reconnecting}
            onClick={onReconnect}
            aria-label="Reconectar API da mesa"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-bold text-white transition-all hover:bg-white/15 disabled:opacity-50 touch-manipulation motion-reduce:transition-none"
          >
            <RotateCw
              className={cn("h-4 w-4", reconnecting && "animate-spin")}
              aria-hidden="true"
            />
            <span>Reconexão</span>
          </button>
        </div>
      )}

      {!connected && (
        <form onSubmit={onConnect} className="space-y-3 border-t border-white/10 pt-3">
          <div>
            <label
              htmlFor="api-provider-select"
              className="mb-1 block text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Provedor
            </label>
            <select
              id="api-provider-select"
              value={provider}
              onChange={(e) => setProvider(e.target.value as ProviderId)}
              className="liquid-glass h-11 w-full rounded-xl px-3 text-sm outline-none"
            >
              {PROVIDER_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[0.6875rem] text-muted-foreground">{selected.help}</p>
          </div>
          <div>
            <label
              htmlFor="api-key-input"
              className="mb-1 block text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Chave da API
            </label>
            <input
              id="api-key-input"
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Cole a chave aqui para conectar ou atualizar"
              className="liquid-glass h-11 w-full rounded-xl px-3 text-sm outline-none"
              autoComplete="off"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-50 hover:brightness-105 transition-all touch-manipulation motion-reduce:transition-none"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Ligar mesa com nova chave
            </button>
          </div>
          {localError && <p className="text-xs text-destructive">{localError}</p>}
        </form>
      )}
    </div>
  );
}

const PAY_STATUS: Record<string, [string, string]> = {
  pending: ["Em análise", "border-tie/30 bg-tie/10 text-tie"],
  approved: ["Aprovado", "border-success/30 bg-success/10 text-success"],
  rejected: ["Recusado", "border-destructive/30 bg-destructive/10 text-destructive"],
};

/** Caixa de comprovativos: o admin abre o ficheiro, confere e libera (ou recusa) o Pro. */
function PaymentsInbox({
  payments,
  profiles,
  loading,
}: {
  payments: PaymentRequest[];
  profiles: Profile[];
  loading: boolean;
}) {
  const queryClient = useQueryClient();
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const review = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) => reviewPayment(id, approve),
    onSuccess: (_d, { approve }) =>
      toast.success(approve ? "Pagamento aprovado: Pro liberado" : "Pagamento recusado"),
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao guardar."),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: allPaymentsQuery.queryKey });
      void queryClient.invalidateQueries({ queryKey: allProfilesQuery.queryKey });
    },
  });

  async function open(path: string) {
    // Open the tab first (pop-up blockers), then point it at the signed link.
    const win = window.open("", "_blank");
    try {
      const url = await proofUrl(path);
      if (win) win.location.href = url;
      else window.location.href = url;
    } catch (err) {
      win?.close();
      toast.error(err instanceof Error ? err.message : "Erro ao abrir.");
    }
  }

  if (loading) return <div className="liquid-glass h-24 animate-pulse rounded-2xl" />;
  if (payments.length === 0)
    return (
      <div className="liquid-glass rounded-2xl p-8 text-center">
        <Inbox className="mx-auto h-6 w-6 text-muted-foreground" />
        <p className="mt-2 text-sm text-muted-foreground">Nenhum comprovativo recebido ainda.</p>
      </div>
    );

  return (
    <ul className="space-y-2">
      {payments.map((pay) => {
        const user = byId.get(pay.user_id);
        const [label, cls] = PAY_STATUS[pay.status] ?? PAY_STATUS["pending"]!;
        return (
          <motion.li key={pay.id} layout className="liquid-glass space-y-3 rounded-2xl p-3">
            <div className="flex items-center gap-2.5">
              <Avatar
                value={user?.avatar_url ?? null}
                name={user?.name ?? ""}
                className="h-9 w-9 shrink-0"
                textClass="text-sm"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{user?.name || "Usuário"}</p>
                <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full border px-2 py-0.5 text-[0.625rem] font-bold uppercase",
                  cls,
                )}
              >
                {label}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-muted-foreground">
              <span className="font-bold text-white/85">{formatKz(pay.amount)}</span>
              <span>{pay.method === "qr" ? "QR Code" : "Referência"}</span>
              <span>
                {new Date(pay.created_at).toLocaleString("pt-PT", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </span>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => open(pay.proof_path)}
                className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] text-xs font-semibold"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Ver comprovativo
              </button>
              {pay.status === "pending" && (
                <>
                  <IconBtn
                    tone="success"
                    label="Aprovar"
                    onClick={() => review.mutate({ id: pay.id, approve: true })}
                  >
                    <Check className="h-4 w-4" />
                  </IconBtn>
                  <IconBtn
                    tone="danger"
                    label="Recusar"
                    onClick={() => review.mutate({ id: pay.id, approve: false })}
                  >
                    <X className="h-4 w-4" />
                  </IconBtn>
                </>
              )}
            </div>
          </motion.li>
        );
      })}
    </ul>
  );
}

const FIELD =
  "liquid-glass h-11 w-full rounded-xl px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-tie/50";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}
