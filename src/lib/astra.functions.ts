import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/auth-middleware";
import { rowToLiveRound } from "./live-table";
import {
  appendMessages,
  ASTRA_CONTEXT_MESSAGES,
  ASTRA_MAX_INPUT,
  astraAllowance,
  astraSystemPrompt,
  astraTier,
  countMessage,
  tableSummary,
  type AstraAllowance,
  type AstraMessage,
} from "./astra";

type Ctx = {
  supabase: import("@supabase/supabase-js").SupabaseClient<
    import("@/integrations/supabase/types").Database
  >;
  userId: string;
};

export interface AstraState {
  messages: AstraMessage[];
  allowance: AstraAllowance;
}

export type AstraSendResult =
  | { ok: true; reply: AstraMessage; allowance: AstraAllowance }
  | { ok: false; error: string; allowance?: AstraAllowance };

const ROUND_COLUMNS =
  "id, settled_at, received_at, outcome, player_dice, banker_dice, player_score, banker_score, multiplier";

/** The caller's tier, checked in the database (approved account, plan, admin role). */
async function callerTier(ctx: Ctx) {
  const [{ data: approved }, { data: isAdmin }, { data: profile }] = await Promise.all([
    ctx.supabase.rpc("is_approved", { _user_id: ctx.userId }),
    ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" }),
    ctx.supabase.from("profiles").select("plan").eq("id", ctx.userId).maybeSingle(),
  ]);
  if (!approved) throw new Error("Conta não aprovada.");
  return astraTier((profile as { plan?: string | null } | null)?.plan, isAdmin === true);
}

async function admin() {
  const mod = await import("./admin-client.server");
  return mod.serviceKey() ? mod.getAdminClient() : null;
}

/** Saved conversation and how many messages are left. */
export const getAstraState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AstraState> => {
    const tier = await callerTier(context);
    const client = await admin();
    const { readUsage } = await import("./astra.server");
    const { parseUsage } = await import("./astra");
    const usage = client ? await readUsage(client, context.userId) : parseUsage(null);
    return { messages: usage.messages, allowance: astraAllowance(usage, tier) };
  });

export const sendAstraMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { message: string }) =>
    z.object({ message: z.string().trim().min(1).max(ASTRA_MAX_INPUT) }).parse(input),
  )
  .handler(async ({ context, data }): Promise<AstraSendResult> => {
    const tier = await callerTier(context);
    const client = await admin();
    if (!client) {
      return {
        ok: false,
        error:
          "O Astra precisa da chave de servidor (DB_SERVICE_ROLE_KEY) para guardar as conversas.",
      };
    }
    const { readUsage, saveUsage, askAstra, AstraAiError } = await import("./astra.server");
    const usage = await readUsage(client, context.userId);
    const allowance = astraAllowance(usage, tier);
    if (!allowance.allowed) {
      return {
        ok: false,
        allowance,
        error:
          allowance.reason === "daily_limit"
            ? "Chegaste ao limite de mensagens de hoje. Volta amanhã."
            : "Já usaste as mensagens grátis. O Astra completo faz parte do Pro.",
      };
    }

    const [roundsRes, settingsRes] = await Promise.all([
      context.supabase
        .from("live_rounds")
        .select(ROUND_COLUMNS)
        .order("settled_at", { ascending: false })
        .limit(100),
      context.supabase.from("robot_settings").select("running").limit(1).maybeSingle(),
    ]);
    const rounds = (roundsRes.data ?? []).map(rowToLiveRound).reverse();
    const robot = settingsRes.data ? { running: settingsRes.data.running === true } : null;

    const now = Date.now();
    const question: AstraMessage = { role: "user", content: data.message, at: now };
    const today = new Date(now).toLocaleDateString("pt-PT", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Africa/Luanda",
    });
    let text: string;
    try {
      text = await askAstra(
        astraSystemPrompt(tableSummary(rounds, robot), today),
        [...usage.messages, question].slice(-ASTRA_CONTEXT_MESSAGES),
      );
    } catch (e) {
      const code = e instanceof AstraAiError ? e.code : "ai_failed";
      const error =
        code === "missing_ai_key"
          ? "O Astra ainda não está ligado neste servidor (falta a IA do Lovable)."
          : code === "rate_limited"
            ? "Muitos pedidos agora. Tenta de novo daqui a pouco."
            : code === "no_credits"
              ? "O Astra está temporariamente indisponível. Avisa o administrador."
              : "O Astra não conseguiu responder. Tenta de novo.";
      // Failed answers don't count against the member.
      return { ok: false, error, allowance };
    }
    const reply: AstraMessage = { role: "assistant", content: text, at: Date.now() };
    const next = appendMessages(countMessage(usage, tier, now), question, reply);
    await saveUsage(client, context.userId, next);
    return { ok: true, reply, allowance: astraAllowance(next, tier) };
  });

/** Clears the saved conversation (the message count stays). */
export const clearAstraHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await callerTier(context);
    const client = await admin();
    if (!client) return { ok: false as const };
    const { readUsage, saveUsage } = await import("./astra.server");
    const usage = await readUsage(client, context.userId);
    await saveUsage(client, context.userId, { ...usage, messages: [] });
    return { ok: true as const };
  });
