import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowUp,
  Crown,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Smile,
  Trash2,
  Users,
  VolumeX,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  getCommunity,
  moderateCommunity,
  postCommunityMessage,
  type CommunityState,
} from "@/lib/community.functions";
import { COMMUNITY_MAX_TEXT, type CommunityMessage } from "@/lib/community";
import { preparePhoto, type PreparedPhoto } from "@/lib/community-photo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_approved/comunidade")({
  head: () => ({
    meta: [
      { title: "Comunidade — Bac Bo" },
      { name: "description", content: "Conversa com os outros membros da plataforma." },
    ],
  }),
  component: CommunityPage,
});

const FEED_KEY = ["community-feed"] as const;
const CHANNEL = "community-feed";
/** Fallback refresh while the tab is open, in case the live signal is missed. */
const POLL_MS = 6_000;

const EMOJIS = [
  "😀",
  "😂",
  "🤣",
  "😍",
  "😎",
  "🤩",
  "🥳",
  "😅",
  "🤔",
  "😴",
  "😡",
  "😭",
  "🙏",
  "👏",
  "👍",
  "👎",
  "💪",
  "🤝",
  "🔥",
  "💯",
  "💰",
  "💸",
  "📈",
  "📉",
  "🎯",
  "🎲",
  "🍀",
  "🚀",
  "⚡",
  "✅",
  "❌",
  "❤️",
];

function CommunityPage() {
  const qc = useQueryClient();
  const fetchFeed = useServerFn(getCommunity);
  const post = useServerFn(postCommunityMessage);
  const moderate = useServerFn(moderateCommunity);
  const feed = useQuery({
    queryKey: FEED_KEY,
    queryFn: () => fetchFeed(),
    refetchInterval: POLL_MS,
  });
  const [input, setInput] = useState("");
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Live signal: when someone posts, everyone re-reads the feed from the server (the signal
  // itself carries no message, so nobody can inject fake ones).
  useEffect(() => {
    const channel = supabase
      .channel(CHANNEL)
      .on("broadcast", { event: "changed" }, () => {
        void qc.invalidateQueries({ queryKey: FEED_KEY });
      })
      .subscribe();
    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [qc]);

  const ping = () => {
    void channelRef.current?.send({ type: "broadcast", event: "changed", payload: {} });
  };

  const send = useMutation({
    mutationFn: (v: { text: string; photo: PreparedPhoto | null }) =>
      post({
        data: {
          text: v.text,
          image: v.photo ? { data: v.photo.data, w: v.photo.w, h: v.photo.h } : null,
        },
      }),
    onSuccess: (res, v) => {
      if (!res.ok) {
        toast.error(res.error);
        setInput((cur) => cur || v.text);
        setPhoto((cur) => cur ?? v.photo);
        return;
      }
      qc.setQueryData<CommunityState>(FEED_KEY, (old) =>
        old && !old.messages.some((m) => m.id === res.message.id)
          ? { ...old, messages: [...old.messages, res.message] }
          : old,
      );
      ping();
    },
    onError: (_e, v) => {
      toast.error("Sem ligação. Tenta de novo.");
      setInput((cur) => cur || v.text);
      setPhoto((cur) => cur ?? v.photo);
    },
  });

  const mod = useMutation({
    mutationFn: (v: { action: "delete" | "mute"; id: string }) => moderate({ data: v }),
    onSuccess: (res, v) => {
      if (!res.ok) {
        toast.error("Não foi possível.");
        return;
      }
      toast.success(v.action === "delete" ? "Mensagem apagada." : "Membro silenciado por 24 h.");
      void qc.invalidateQueries({ queryKey: FEED_KEY });
      ping();
    },
    onError: () => toast.error("Não foi possível."),
  });

  const messages = feed.data?.messages ?? [];
  const me = feed.data?.me;
  const muted = !!me?.mutedUntil;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  const submit = () => {
    const text = input.trim();
    if ((!text && !photo) || send.isPending || preparing || muted) return;
    setInput("");
    setPhoto(null);
    setEmojiOpen(false);
    send.mutate({ text, photo });
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPreparing(true);
    try {
      setPhoto(await preparePhoto(file));
    } catch (e) {
      toast.error(
        e instanceof Error && e.message === "too_big"
          ? "A foto é grande demais."
          : "Não foi possível abrir essa foto.",
      );
    } finally {
      setPreparing(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const addEmoji = (emoji: string) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? input.length;
    const end = el?.selectionEnd ?? input.length;
    const next = (input.slice(0, start) + emoji + input.slice(end)).slice(0, COMMUNITY_MAX_TEXT);
    setInput(next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = Math.min(start + emoji.length, next.length);
      el?.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className="flex min-h-[calc(100dvh-9rem)] flex-col gap-3">
      <header className="pt-1">
        <h1 className="flex items-center gap-2 font-display text-xl font-black tracking-tight sm:text-2xl">
          <Users className="h-5 w-5 text-player-glow" aria-hidden="true" /> Comunidade
        </h1>
        <p className="text-xs font-semibold text-muted-foreground">
          Troca ideias com os outros membros · com respeito e sem links
        </p>
      </header>

      <section
        aria-label="Mensagens da comunidade"
        aria-live="polite"
        className="flex flex-1 flex-col gap-2.5"
      >
        {feed.isLoading ? (
          <div className="flex flex-1 items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" aria-label="A carregar" />
          </div>
        ) : feed.isError ? (
          <div className="glass-premium rounded-xl px-4 py-8 text-center text-sm text-muted-foreground">
            Não foi possível abrir a Comunidade.{" "}
            <button
              type="button"
              className="font-bold text-white underline"
              onClick={() => feed.refetch()}
            >
              Tentar de novo
            </button>
          </div>
        ) : messages.length === 0 ? (
          <div className="glass-premium flex flex-col items-center rounded-xl px-5 py-10 text-center">
            <div className="glass-icon h-14 w-14">
              <Users className="h-6 w-6 text-player-glow" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-display text-base font-black">Ainda ninguém falou</h2>
            <p className="mt-1 max-w-[280px] text-xs text-muted-foreground">
              Sê o primeiro: partilha como está a ser a tua sessão ou pergunta algo à comunidade.
            </p>
          </div>
        ) : (
          messages.map((m, i) => (
            <Message
              key={m.id}
              message={m}
              mine={m.userId === me?.userId}
              grouped={
                i > 0 &&
                messages[i - 1]!.userId === m.userId &&
                m.at - messages[i - 1]!.at < 120_000
              }
              canModerate={!!me?.isAdmin && m.userId !== me.userId}
              onModerate={(action) => mod.mutate({ action, id: m.id })}
              onOpenImage={setViewing}
            />
          ))
        )}
        <div ref={endRef} />
      </section>

      {muted ? (
        <div className="glass-premium sticky bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.25rem)] z-30 rounded-xl px-4 py-4 text-center text-xs text-muted-foreground">
          Foste silenciado pelo admin até {formatTime(me!.mutedUntil!)}. Podes continuar a ler.
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="sticky bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+4.25rem)] z-30"
        >
          {emojiOpen && (
            <div
              role="listbox"
              aria-label="Emojis"
              className="mb-2 grid grid-cols-8 gap-1 rounded-2xl border border-white/15 bg-[#10141e]/95 p-2 shadow-[0_14px_36px_-8px_rgba(0,0,0,0.8)] backdrop-blur-xl"
            >
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => addEmoji(e)}
                  className="flex h-9 items-center justify-center rounded-lg text-xl transition-colors hover:bg-white/10"
                >
                  {e}
                </button>
              ))}
            </div>
          )}
          <div className="rounded-2xl border border-white/15 bg-[#10141e]/95 p-2 shadow-[0_14px_36px_-8px_rgba(0,0,0,0.8)] backdrop-blur-xl">
            {(photo || preparing) && (
              <div className="relative mb-2 ml-1 inline-block">
                {photo ? (
                  <img
                    src={photo.preview}
                    alt="Foto a enviar"
                    className="h-20 w-auto max-w-[160px] rounded-xl object-cover ring-1 ring-white/15"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-xl bg-white/[0.05] ring-1 ring-white/15">
                    <Loader2 className="h-4 w-4 animate-spin text-white/70" />
                  </div>
                )}
                {photo && (
                  <button
                    type="button"
                    onClick={() => setPhoto(null)}
                    aria-label="Remover foto"
                    className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/80 text-white ring-1 ring-white/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
            <div className="flex items-end gap-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void pickPhoto(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={preparing || send.isPending}
                aria-label="Enviar foto"
                className="flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-white/70 transition-colors hover:bg-white/[0.08] hover:text-white disabled:opacity-40"
              >
                <ImagePlus className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setEmojiOpen((o) => !o)}
                aria-label="Emojis"
                aria-expanded={emojiOpen}
                className={cn(
                  "flex h-11 w-10 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-white/[0.08] hover:text-white",
                  emojiOpen ? "text-player-glow" : "text-white/70",
                )}
              >
                <Smile className="h-5 w-5" />
              </button>
              <label htmlFor="community-input" className="sr-only">
                Mensagem para a comunidade
              </label>
              <textarea
                ref={inputRef}
                id="community-input"
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, COMMUNITY_MAX_TEXT))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    submit();
                  }
                }}
                rows={1}
                placeholder={photo ? "Legenda (opcional)…" : "Escreve para a comunidade…"}
                className="max-h-32 min-h-[44px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none"
              />
              <button
                type="submit"
                disabled={(!input.trim() && !photo) || send.isPending || preparing}
                aria-label="Enviar"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-player-glow to-player text-background transition-opacity disabled:opacity-40"
              >
                {send.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowUp className="h-4 w-4" strokeWidth={2.6} />
                )}
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-center text-[10px] text-white/45">
            Nada de links, spam ou promessas de ganhos. Joga com responsabilidade.
          </p>
        </form>
      )}

      {viewing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto"
          onClick={() => setViewing(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
        >
          <img src={viewing} alt="" className="max-h-full max-w-full rounded-xl object-contain" />
          <button
            type="button"
            onClick={() => setViewing(null)}
            aria-label="Fechar"
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}

function Message({
  message,
  mine,
  grouped,
  canModerate,
  onModerate,
  onOpenImage,
}: {
  message: CommunityMessage;
  mine: boolean;
  grouped: boolean;
  canModerate: boolean;
  onModerate: (action: "delete" | "mute") => void;
  onOpenImage: (url: string) => void;
}) {
  const img = message.image;
  return (
    <div
      className={cn(
        "group flex flex-col",
        mine ? "items-end" : "items-start",
        grouped && "-mt-1.5",
      )}
    >
      {!grouped && (
        <div
          className={cn(
            "mb-1 flex items-center gap-1.5 px-1 text-[11px]",
            mine && "flex-row-reverse",
          )}
        >
          <span className="font-bold text-white/85">{mine ? "Tu" : message.name}</span>
          <Badge badge={message.badge} />
          <span className="text-white/40">{formatTime(message.at)}</span>
        </div>
      )}
      <div className={cn("flex max-w-[88%] items-end gap-1.5", mine && "flex-row-reverse")}>
        <div
          className={cn(
            "overflow-hidden rounded-2xl text-sm leading-relaxed",
            img ? "p-1" : "px-3.5 py-2",
            mine
              ? "rounded-br-md bg-player/25 text-white ring-1 ring-player/30"
              : message.badge === "admin"
                ? "rounded-bl-md border border-tie/35 bg-tie/10 text-white/95"
                : "glass-premium rounded-bl-md text-white/90",
          )}
        >
          {img && (
            <button
              type="button"
              onClick={() => onOpenImage(img.url)}
              aria-label="Ver foto"
              className="block overflow-hidden rounded-xl"
            >
              <img
                src={img.url}
                alt={message.text || `Foto de ${message.name}`}
                width={img.w}
                height={img.h}
                loading="lazy"
                className="max-h-72 w-auto max-w-full bg-white/5 object-cover"
                style={{ aspectRatio: `${img.w} / ${img.h}` }}
              />
            </button>
          )}
          {message.text && (
            <p className={cn("whitespace-pre-wrap break-words", img && "px-2.5 pb-1.5 pt-1.5")}>
              {message.text}
            </p>
          )}
        </div>
        {canModerate && (
          <div className="flex shrink-0 gap-1 opacity-60 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={() => onModerate("delete")}
              aria-label={`Apagar mensagem de ${message.name}`}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/70 hover:text-banker-glow"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onModerate("mute")}
              aria-label={`Silenciar ${message.name} por 24 horas`}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/70 hover:text-tie-glow"
            >
              <VolumeX className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Badge({ badge }: { badge: CommunityMessage["badge"] }) {
  if (badge === "admin") {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-tie/15 px-1.5 py-px text-[9px] font-extrabold uppercase tracking-wider text-tie-glow ring-1 ring-tie/35">
        <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" /> Admin
      </span>
    );
  }
  if (badge === "pro") {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-player/15 px-1.5 py-px text-[9px] font-extrabold uppercase tracking-wider text-player-glow ring-1 ring-player-glow/35">
        <Crown className="h-2.5 w-2.5" aria-hidden="true" /> Pro
      </span>
    );
  }
  return null;
}

function formatTime(at: number): string {
  const d = new Date(at);
  const today = new Date();
  const time = d.toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === today.toDateString()
    ? time
    : `${d.toLocaleDateString("pt-PT", { day: "2-digit", month: "2-digit" })} ${time}`;
}
