import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowUp, Crown, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  clearAstraHistory,
  getAstraState,
  sendAstraMessage,
  type AstraState,
} from "@/lib/astra.functions";
import { Emoji3D } from "@/components/bacbo/Scoreboard";
import robotEmoji from "@/assets/emoji/robot.webp";
import { ASTRA_MAX_INPUT, type AstraMessage } from "@/lib/astra";
import { cn } from "@/lib/utils";

/** The Astra chat is switched off for now: set to true to bring it back (and re-add the tab in BottomNav). */
const ASTRA_ENABLED = false;

export const Route = createFileRoute("/_authenticated/_approved/chat")({
  beforeLoad: () => {
    if (!ASTRA_ENABLED) throw redirect({ to: "/robos" });
  },
  head: () => ({
    meta: [
      { title: "Chat — Astra" },
      { name: "description", content: "Astra, o analista de IA da plataforma Bac Bo." },
    ],
  }),
  component: ChatPage,
});

const STATE_KEY = ["astra-state"] as const;

const QUICK_PROMPTS = [
  "Como está a mesa agora?",
  "Monta uma gestão de banca para 10.000 Kz",
  "Como funcionam os sinais do robô?",
  "Vale a pena apostar no empate?",
];

function ChatPage() {
  const qc = useQueryClient();
  const fetchState = useServerFn(getAstraState);
  const send = useServerFn(sendAstraMessage);
  const clear = useServerFn(clearAstraHistory);
  const state = useQuery({ queryKey: STATE_KEY, queryFn: () => fetchState(), staleTime: 60_000 });
  const [pending, setPending] = useState<AstraMessage | null>(null);
  const [input, setInput] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const ask = useMutation({
    mutationFn: (message: string) => send({ data: { message } }),
    onMutate: (message) => setPending({ role: "user", content: message, at: Date.now() }),
    onSuccess: (res, message) => {
      qc.setQueryData<AstraState>(STATE_KEY, (old) => {
        if (!old) return old;
        if (!res.ok) return res.allowance ? { ...old, allowance: res.allowance } : old;
        const question: AstraMessage = { role: "user", content: message, at: res.reply.at };
        return { messages: [...old.messages, question, res.reply], allowance: res.allowance };
      });
      if (!res.ok) {
        toast.error(res.error);
        setInput((cur) => cur || message);
      }
    },
    onError: (_e, message) => {
      toast.error("Sem ligação. Tenta de novo.");
      setInput((cur) => cur || message);
    },
    onSettled: () => setPending(null),
  });

  const wipe = useMutation({
    mutationFn: () => clear(),
    onSuccess: () =>
      qc.setQueryData<AstraState>(STATE_KEY, (old) => (old ? { ...old, messages: [] } : old)),
  });

  const messages = state.data?.messages ?? [];
  const allowance = state.data?.allowance;
  const blocked = allowance ? !allowance.allowed : false;
  const shown = pending ? [...messages, pending] : messages;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [shown.length, ask.isPending]);

  const submit = (text: string) => {
    const message = text.trim();
    if (!message || ask.isPending || blocked) return;
    setInput("");
    ask.mutate(message);
  };

  return (
    <div className="flex min-h-[calc(100dvh-9rem)] flex-col gap-3">
      <header className="flex items-start justify-between gap-3 pt-1">
        <div>
          <h1 className="flex items-center gap-2 font-display text-xl font-black tracking-tight sm:text-2xl">
            <Emoji3D src={robotEmoji} size={26} /> Astra
          </h1>
          <p className="text-xs font-semibold text-muted-foreground">
            Analista de IA da plataforma · estratégia, banca e dúvidas
          </p>
        </div>
        <div className="flex items-center gap-2">
          {allowance && <AllowanceBadge allowance={allowance} />}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => wipe.mutate()}
              disabled={wipe.isPending || ask.isPending}
              aria-label="Limpar conversa"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/70 transition-colors hover:text-white disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      <section
        aria-label="Conversa com o Astra"
        aria-live="polite"
        className="flex flex-1 flex-col gap-3"
      >
        {state.isLoading ? (
          <div className="flex flex-1 items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" aria-label="A carregar" />
          </div>
        ) : state.isError ? (
          <div className="glass-premium rounded-xl px-4 py-8 text-center text-sm text-muted-foreground">
            Não foi possível abrir o chat.{" "}
            <button
              type="button"
              className="font-bold text-white underline"
              onClick={() => state.refetch()}
            >
              Tentar de novo
            </button>
          </div>
        ) : shown.length === 0 ? (
          <Welcome onPick={submit} disabled={blocked} />
        ) : (
          shown.map((m, i) => <Bubble key={`${m.at}-${i}`} message={m} />)
        )}
        {ask.isPending && <Thinking />}
        <div ref={endRef} />
      </section>

      {blocked && allowance ? (
        <Blocked reason={allowance.reason} />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
          className="sticky bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.25rem)] z-30"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-white/15 bg-[#10141e]/95 p-2 shadow-[0_14px_36px_-8px_rgba(0,0,0,0.8)] backdrop-blur-xl">
            <label htmlFor="astra-input" className="sr-only">
              Pergunta para o Astra
            </label>
            <textarea
              id="astra-input"
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, ASTRA_MAX_INPUT))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit(input);
                }
              }}
              rows={1}
              placeholder="Pergunta sobre estratégia, banca ou a plataforma…"
              className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || ask.isPending}
              aria-label="Enviar"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-player-glow to-player text-background transition-opacity disabled:opacity-40"
            >
              {ask.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" strokeWidth={2.6} />
              )}
            </button>
          </div>
          <p className="mt-1.5 text-center text-[10px] text-white/45">
            O Astra analisa dados e não garante resultados. Joga com responsabilidade.
          </p>
        </form>
      )}
    </div>
  );
}

function AllowanceBadge({ allowance }: { allowance: AstraState["allowance"] }) {
  if (allowance.remaining === null) return null;
  const label =
    allowance.tier === "pro" ? `${allowance.remaining} hoje` : `${allowance.remaining} grátis`;
  return (
    <span
      className={cn(
        "flex h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold",
        allowance.tier === "pro"
          ? "border-tie/40 bg-tie/10 text-tie-glow"
          : "border-white/10 bg-white/[0.05] text-white/75",
      )}
    >
      {allowance.tier === "pro" && <Crown className="h-3.5 w-3.5" aria-hidden="true" />}
      {label}
    </span>
  );
}

function Welcome({ onPick, disabled }: { onPick: (text: string) => void; disabled: boolean }) {
  return (
    <div className="glass-premium flex flex-col items-center rounded-xl px-5 py-8 text-center">
      <div className="glass-icon h-14 w-14">
        <Emoji3D src={robotEmoji} size={38} className="animate-bob" />
      </div>
      <h2 className="mt-3 font-display text-base font-black">Olá, sou o Astra</h2>
      <p className="mt-1 max-w-[300px] text-xs text-muted-foreground">
        Leio a mesa ao vivo, faço as contas da tua banca e pesquiso na internet quando é preciso.
      </p>
      <div className="mt-5 flex w-full max-w-sm flex-col gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={disabled}
            onClick={() => onPick(q)}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-left text-xs font-semibold text-white/85 transition-colors hover:bg-white/[0.08] disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

function Bubble({ message }: { message: AstraMessage }) {
  const mine = message.role === "user";
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
          mine
            ? "rounded-br-md bg-player/25 text-white ring-1 ring-player/30"
            : "glass-premium rounded-bl-md text-white/90",
        )}
      >
        {mine ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <Markdown text={message.content} />
        )}
      </div>
    </div>
  );
}

function Thinking() {
  return (
    <div className="flex justify-start">
      <div className="glass-premium flex items-center gap-2 rounded-2xl rounded-bl-md px-3.5 py-2.5 text-xs text-muted-foreground">
        <Emoji3D src={robotEmoji} size={18} className="animate-bob" /> O Astra está a analisar…
      </div>
    </div>
  );
}

function Blocked({ reason }: { reason: AstraState["allowance"]["reason"] }) {
  if (reason === "daily_limit") {
    return (
      <div className="glass-premium rounded-xl px-4 py-5 text-center text-xs text-muted-foreground">
        Chegaste ao limite de mensagens de hoje. O Astra volta amanhã.
      </div>
    );
  }
  return (
    <section className="glass-premium relative flex flex-col items-center overflow-hidden rounded-xl px-5 py-6 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-tie/40 bg-tie/10 text-tie-glow">
        <Crown className="h-5 w-5" />
      </span>
      <h2 className="mt-3 font-display text-base font-black">O Astra completo é do Pro</h2>
      <p className="mt-1 max-w-[280px] text-xs text-muted-foreground">
        Já usaste as tuas mensagens grátis. No Pro, falas com o Astra todos os dias.
      </p>
      <Link
        to="/plano"
        className="mt-4 flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-tie-glow to-tie px-6 font-display text-sm font-black uppercase tracking-wider text-background"
      >
        <Crown className="h-4 w-4" /> Ver Plano Pro
      </Link>
    </section>
  );
}

/** Small, safe markdown: headings, bullet and numbered lists, **bold** and links. */
function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={blocks.length}
        className={cn("my-1.5 space-y-1 pl-5", list.ordered ? "list-decimal" : "list-disc")}
      >
        {list.items.map((it, i) => (
          <li key={i}>{inline(it)}</li>
        ))}
      </Tag>,
    );
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = !!numbered;
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]!);
      continue;
    }
    flush();
    if (!line.trim()) continue;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(
        <p key={blocks.length} className="mt-2 font-display font-black text-white first:mt-0">
          {inline(heading[1]!)}
        </p>,
      );
    } else if (/^-{3,}$/.test(line.trim())) {
      blocks.push(<hr key={blocks.length} className="my-2 border-white/10" />);
    } else {
      blocks.push(
        <p key={blocks.length} className="my-1 first:mt-0 last:mb-0">
          {inline(line)}
        </p>,
      );
    }
  }
  flush();
  return <div className="break-words">{blocks}</div>;
}

const INLINE = /(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)]+)/g;

function inline(text: string): ReactNode {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-bold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    const md = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    const url = md ? md[2]! : /^https?:\/\//.test(part) ? part : null;
    if (url) {
      return (
        <a
          key={i}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-player-glow underline underline-offset-2"
        >
          {md ? md[1] : url.replace(/^https?:\/\//, "").slice(0, 48)}
        </a>
      );
    }
    return <Fragment key={i}>{part.replace(/\*([^*]+)\*/g, "$1")}</Fragment>;
  });
}
