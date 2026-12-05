import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/auth-middleware";
import {
  appendMessage,
  badgeFor,
  cleanText,
  COMMUNITY_IMAGE_SIDE,
  COMMUNITY_MAX_IMAGE_BYTES,
  COMMUNITY_MAX_TEXT,
  displayName,
  hasLink,
  imageType,
  muteMember,
  postBlock,
  removeMessage,
  type CommunityImage,
  type CommunityMessage,
} from "./community";

type Ctx = {
  supabase: import("@supabase/supabase-js").SupabaseClient<
    import("@/integrations/supabase/types").Database
  >;
  userId: string;
};

export interface CommunityState {
  messages: CommunityMessage[];
  me: { userId: string; isAdmin: boolean; mutedUntil: number | null };
}

export type CommunityPostResult =
  { ok: true; message: CommunityMessage } | { ok: false; error: string };

/** Who is calling: only approved members take part; admins moderate. */
async function caller(ctx: Ctx) {
  const [{ data: approved }, { data: isAdmin }, { data: profile }] = await Promise.all([
    ctx.supabase.rpc("is_approved", { _user_id: ctx.userId }),
    ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" }),
    ctx.supabase.from("profiles").select("name, plan").eq("id", ctx.userId).maybeSingle(),
  ]);
  if (!approved) throw new Error("Conta não aprovada.");
  const p = profile as { name?: string | null; plan?: string | null } | null;
  return { isAdmin: isAdmin === true, name: displayName(p?.name), plan: p?.plan ?? null };
}

async function admin() {
  const mod = await import("./admin-client.server");
  return mod.serviceKey() ? mod.getAdminClient() : null;
}

const NO_SERVER =
  "A Comunidade precisa da chave de servidor (DB_SERVICE_ROLE_KEY) para guardar as mensagens.";

export const getCommunity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<CommunityState> => {
    const me = await caller(context);
    const client = await admin();
    const { readFeed } = await import("./community.server");
    const feed = client ? await readFeed(client) : { messages: [], mutes: {} };
    const until = feed.mutes[context.userId] ?? 0;
    return {
      messages: feed.messages,
      me: {
        userId: context.userId,
        isAdmin: me.isAdmin,
        mutedUntil: until > Date.now() ? until : null,
      },
    };
  });

function blockMessage(reason: "muted" | "too_fast" | "per_minute"): string {
  if (reason === "muted") return "Estás silenciado na Comunidade por agora.";
  if (reason === "too_fast") return "Calma, espera uns segundos entre mensagens.";
  return "Muitas mensagens seguidas. Espera um minuto.";
}

const postInput = z
  .object({
    text: z.string().trim().max(COMMUNITY_MAX_TEXT),
    image: z
      .object({
        // Base64 of the photo the app already compressed.
        data: z
          .string()
          .min(16)
          .max(Math.ceil((COMMUNITY_MAX_IMAGE_BYTES * 4) / 3) + 8),
        w: z
          .number()
          .int()
          .min(1)
          .max(COMMUNITY_IMAGE_SIDE * 4),
        h: z
          .number()
          .int()
          .min(1)
          .max(COMMUNITY_IMAGE_SIDE * 4),
      })
      .nullish(),
  })
  .refine((v) => v.text.length > 0 || !!v.image, "Mensagem vazia.");

export const postCommunityMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: z.input<typeof postInput>) => postInput.parse(input))
  .handler(async ({ context, data }): Promise<CommunityPostResult> => {
    const me = await caller(context);
    const text = cleanText(data.text);
    if (!text && !data.image) return { ok: false, error: "Escreve uma mensagem." };
    if (hasLink(text) && !me.isAdmin) {
      return { ok: false, error: "Links não são permitidos na Comunidade." };
    }
    const client = await admin();
    if (!client) return { ok: false, error: NO_SERVER };
    const { updateFeed, readFeed, uploadPhoto, deletePhoto } = await import("./community.server");

    // Check mute and spam before spending an upload on the photo.
    const early = me.isAdmin ? null : postBlock(await readFeed(client), context.userId, Date.now());
    if (early) return { ok: false, error: blockMessage(early.reason) };

    let image: CommunityImage | null = null;
    if (data.image) {
      const bytes = Uint8Array.from(Buffer.from(data.image.data, "base64"));
      const type = imageType(bytes);
      if (!type) return { ok: false, error: "Só fotos JPG, PNG ou WebP." };
      if (bytes.byteLength > COMMUNITY_MAX_IMAGE_BYTES) {
        return { ok: false, error: "A foto é grande demais." };
      }
      try {
        const up = await uploadPhoto(client, bytes, type);
        image = { ...up, w: data.image.w, h: data.image.h };
      } catch (e) {
        console.error("community photo upload failed", e);
        return { ok: false, error: "Não foi possível enviar a foto. Tenta de novo." };
      }
    }

    const now = Date.now();
    const out = await updateFeed(client, (feed) => {
      const block = me.isAdmin ? null : postBlock(feed, context.userId, now);
      if (block) {
        const res: CommunityPostResult = { ok: false, error: blockMessage(block.reason) };
        return { feed: null, result: { res, dropped: [] as string[] } };
      }
      const message: CommunityMessage = {
        id: crypto.randomUUID(),
        userId: context.userId,
        name: me.name,
        badge: badgeFor(me.plan, me.isAdmin),
        text,
        image,
        at: now,
      };
      const next = appendMessage(feed, message, now);
      const kept = new Set(next.messages.map((m) => m.id));
      // Photos of messages that rolled off the feed are deleted too.
      const dropped = feed.messages
        .filter((m) => !kept.has(m.id) && m.image)
        .map((m) => m.image!.path);
      return { feed: next, result: { res: { ok: true, message } as CommunityPostResult, dropped } };
    });
    if (!out.res.ok && image) await deletePhoto(client, image.path);
    for (const path of out.dropped) await deletePhoto(client, path);
    return out.res;
  });

export const moderateCommunity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { action: "delete" | "mute"; id: string }) =>
    z.object({ action: z.enum(["delete", "mute"]), id: z.string().min(1).max(100) }).parse(input),
  )
  .handler(async ({ context, data }): Promise<{ ok: boolean }> => {
    const me = await caller(context);
    if (!me.isAdmin) throw new Error("Só o admin pode moderar.");
    const client = await admin();
    if (!client) throw new Error(NO_SERVER);
    const { updateFeed, deletePhoto } = await import("./community.server");
    const now = Date.now();
    return updateFeed<{ ok: boolean }>(client, (feed) => {
      if (data.action === "delete") {
        const photo = feed.messages.find((m) => m.id === data.id)?.image?.path;
        if (photo) void deletePhoto(client, photo);
        return { feed: removeMessage(feed, data.id), result: { ok: true } };
      }
      // Mute the author of the chosen message for a day.
      const target = feed.messages.find((m) => m.id === data.id);
      if (!target || target.userId === context.userId) return { feed: null, result: { ok: false } };
      return { feed: muteMember(feed, target.userId, now), result: { ok: true } };
    });
  });
