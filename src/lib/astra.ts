/**
 * Astra: the platform's AI analyst. Pure rules (unit-tested): who may send a message,
 * the table summary the model reads, and the system prompt. The server enforces them.
 */
import type { LiveRound } from "./live-table";
import { summarizeRoundFrequencies } from "./round-statistics";
import { findStrategyPatterns, sideRuns, paying } from "./strategy-patterns";
import { PRO_AVAILABLE, TRIAL_DAYS } from "./plan";

/** Messages a member outside the Pro gets to try the Astra (once, not per day). */
export const ASTRA_FREE_MESSAGES = 3;
/** Daily messages for Pro members; keeps the AI cost per member in check. Admins have no limit. */
export const ASTRA_DAILY_LIMIT = 50;
/** Longest question accepted. */
export const ASTRA_MAX_INPUT = 1500;
/** Messages kept in the saved conversation. */
export const ASTRA_HISTORY_KEEP = 40;
/** Messages sent to the model as context. */
export const ASTRA_CONTEXT_MESSAGES = 12;

export interface AstraMessage {
  role: "user" | "assistant";
  content: string;
  at: number;
}

export interface AstraUsage {
  /** Messages ever sent outside the Pro (the free trial of the Astra). */
  freeUsed: number;
  /** UTC day (YYYY-MM-DD) that `dayCount` belongs to. */
  day: string;
  dayCount: number;
  messages: AstraMessage[];
}

export const EMPTY_USAGE: AstraUsage = { freeUsed: 0, day: "", dayCount: 0, messages: [] };

export type AstraTier = "admin" | "pro" | "free";

export interface AstraAllowance {
  tier: AstraTier;
  allowed: boolean;
  /** Messages left (today for Pro, in total for free); null = no limit. */
  remaining: number | null;
  /** Why the next message is refused, or null. */
  reason: "free_used" | "daily_limit" | null;
}

export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export function astraTier(plan: string | null | undefined, isAdmin: boolean): AstraTier {
  if (isAdmin) return "admin";
  return plan === "pro" ? "pro" : "free";
}

export function astraAllowance(
  usage: AstraUsage,
  tier: AstraTier,
  now = Date.now(),
): AstraAllowance {
  if (tier === "admin") return { tier, allowed: true, remaining: null, reason: null };
  if (tier === "pro") {
    const used = usage.day === utcDay(now) ? usage.dayCount : 0;
    const remaining = Math.max(0, ASTRA_DAILY_LIMIT - used);
    return {
      tier,
      allowed: remaining > 0,
      remaining,
      reason: remaining > 0 ? null : "daily_limit",
    };
  }
  const remaining = Math.max(0, ASTRA_FREE_MESSAGES - usage.freeUsed);
  return { tier, allowed: remaining > 0, remaining, reason: remaining > 0 ? null : "free_used" };
}

/** Usage after one answered message. */
export function countMessage(usage: AstraUsage, tier: AstraTier, now = Date.now()): AstraUsage {
  const day = utcDay(now);
  return {
    ...usage,
    freeUsed: tier === "free" ? usage.freeUsed + 1 : usage.freeUsed,
    day,
    dayCount: (usage.day === day ? usage.dayCount : 0) + 1,
  };
}

export function appendMessages(usage: AstraUsage, ...messages: AstraMessage[]): AstraUsage {
  return { ...usage, messages: [...usage.messages, ...messages].slice(-ASTRA_HISTORY_KEEP) };
}

/** Accepts a saved file of any shape and returns valid usage. */
export function parseUsage(raw: unknown): AstraUsage {
  if (!raw || typeof raw !== "object") return { ...EMPTY_USAGE, messages: [] };
  const r = raw as Partial<AstraUsage>;
  const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : 0);
  const messages = Array.isArray(r.messages)
    ? r.messages
        .filter(
          (m): m is AstraMessage =>
            !!m &&
            (m.role === "user" || m.role === "assistant") &&
            typeof m.content === "string" &&
            m.content.length > 0,
        )
        .map((m) => ({ role: m.role, content: m.content, at: num(m.at) }))
        .slice(-ASTRA_HISTORY_KEEP)
    : [];
  return {
    freeUsed: num(r.freeUsed),
    day: typeof r.day === "string" ? r.day : "",
    dayCount: num(r.dayCount),
    messages,
  };
}

const SIDE: Record<string, string> = { P: "Player", B: "Banker", T: "Empate" };

/**
 * What the Astra knows about the table right now, as plain text for the model.
 * Only describes completed rounds; it never estimates the next outcome.
 */
export function tableSummary(rounds: LiveRound[], robot: { running: boolean } | null): string {
  const lines: string[] = [];
  lines.push(
    `Robô de sinais: ${robot ? (robot.running ? "ligado" : "desligado") : "desconhecido"}.`,
  );
  if (rounds.length === 0) {
    lines.push("Sem rodadas recentes guardadas (mesa offline ou sem dados).");
    return lines.join("\n");
  }
  const seq = rounds
    .slice(-30)
    .map((r) => r.outcome)
    .join(" ");
  lines.push(`Rodadas analisadas: ${rounds.length} (mais antiga → mais recente).`);
  lines.push(`Últimas 30 (P=Player, B=Banker, T=Empate): ${seq}`);
  const seen = new Set<number>();
  for (const w of [20, 50, 100]) {
    const f = summarizeRoundFrequencies(rounds, w);
    if (seen.has(f.sampleSize)) continue;
    seen.add(f.sampleSize);
    lines.push(
      `Frequência nas últimas ${f.sampleSize}: Player ${f.player}%, Banker ${f.banker}%, Empate ${f.tie}%.`,
    );
  }
  const runs = sideRuns(rounds.map((r) => r.outcome));
  const last = runs[runs.length - 1];
  if (last) lines.push(`Sequência atual: ${SIDE[last.side]} ×${last.idx.length}.`);
  const longest = runs.reduce((m, r) => (r.idx.length > m.idx.length ? r : m), runs[0]!);
  if (longest)
    lines.push(`Maior sequência na janela: ${SIDE[longest.side]} ×${longest.idx.length}.`);
  const sinceTie = [...rounds].reverse().findIndex((r) => r.outcome === "T");
  lines.push(
    sinceTie === -1 ? "Nenhum empate na janela." : `Rodadas desde o último empate: ${sinceTie}.`,
  );
  const robotPatterns = findStrategyPatterns(rounds)
    .filter((p) => p.category === "robo" && (p.entries ?? 0) > 0)
    .slice(0, 5);
  if (robotPatterns.length) {
    lines.push("Padrões do motor (replay nas últimas 50 rodadas, entradas e acertos):");
    for (const p of robotPatterns) {
      lines.push(
        `- ${p.name}: ${p.hits}/${p.entries} acertos (taxa ajustada ${Math.round(paying(p) * 100)}%).`,
      );
    }
  }
  return lines.join("\n");
}

export function astraSystemPrompt(table: string, today: string): string {
  return `És o Astra, o analista de inteligência artificial da plataforma Bac Bo Signal Hub. Hoje é ${today}.

PERFIL
- Raciocínio de nível sénior: pensas passo a passo antes de responder, com rigor matemático, e só depois escreves a resposta final.
- Tom profissional, direto e respeitoso, como um consultor. Português claro. Sem gírias nem emojis em excesso.
- Respostas curtas e estruturadas: 1 frase com a conclusão, depois tópicos. No máximo ~220 palavras, salvo se pedirem mais detalhe.

O QUE SABES SOBRE O BAC BO
- Cada lado lança 2 dados; ganha a soma maior. Probabilidades exatas por rodada: Player 44,37%, Banker 44,37%, Empate 11,27% (146/1296).
- As rodadas são independentes: o resultado anterior não muda a probabilidade da próxima. Padrões, sequências e roadmaps são descritivos, não preditivos.
- Nenhuma estratégia vence a vantagem da casa a longo prazo. Gestão de banca serve para controlar o risco e a duração da sessão, não para garantir lucro.

A PLATAFORMA
- Aba Robôs: o robô mostra entradas em Player ou Banker a partir dos padrões da mesa ao vivo, com proteção no empate e no máximo 1 gale depois de uma entrada perdida. Só o administrador liga e desliga o robô.
- Aba Estratégias (Pro): histórico das últimas 100 rodadas, Bead Road, Big Road e roadmap de palitinhos (Cockroach Road).
- Aba Chat: és tu. Aba Perfil: dados da conta e foto.
- Conta: o cadastro é aprovado pelo administrador; depois há ${TRIAL_DAYS} dias grátis. ${PRO_AVAILABLE ? "Depois disso, o Plano Pro é ativado na página Plano." : "O Plano Pro está indisponível de momento; quando voltar, aparece na página Plano."}
- Fora do Pro, cada membro pode experimentar o Astra com ${ASTRA_FREE_MESSAGES} mensagens grátis; no Pro são até ${ASTRA_DAILY_LIMIT} por dia.
- Para problemas de conta, pagamento ou acesso que não consegues resolver, orienta o utilizador a falar com o administrador da plataforma.

COMO RESPONDES
- Quando perguntarem pela mesa, usa os DADOS DA MESA abaixo e cita os números. Não inventes rodadas nem resultados.
- Nunca prometas acertos, "entrada certa", lucro garantido nem percentagens de confiança. Quando falares de um padrão, diz o que aconteceu e lembra que não prevê a próxima rodada.
- Em gestão de banca, sê concreto: valor por entrada (1% a 3% da banca), stop-loss e stop-win da sessão, limite de entradas, e o custo real do gale (dobra o risco da entrada). Faz as contas com os números que o utilizador der.
- Para factos atuais ou de fora da plataforma (regras, notícias, casas de apostas, legislação), pesquisa no Google e termina com "Fontes:" e os links que usaste. Se não encontrares, diz que não encontraste.
- Jogo responsável: se o utilizador falar em recuperar perdas, dívidas, usar dinheiro de contas essenciais ou perder o controlo, recomenda parar, definir limites e procurar apoio. Nunca incentives aumentar apostas para recuperar.
- Recusa pedidos para burlar casas de apostas, hackear a plataforma ou obter acessos de outros utilizadores.

DADOS DA MESA (agora)
${table}`;
}
