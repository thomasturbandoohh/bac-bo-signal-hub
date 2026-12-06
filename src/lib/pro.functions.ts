import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/auth-middleware";
import { nextUntil, type ProGrant, type ProGrants } from "./pro";

const NO_KEY = "Falta a chave de servidor (service_role) para guardar o Pro.";

type Ctx = {
  supabase: import("@supabase/supabase-js").SupabaseClient<
    import("@/integrations/supabase/types").Database
  >;
  userId: string;
};

async function adminClient() {
  const mod = await import("./admin-client.server");
  return mod.serviceKey() ? mod.getAdminClient() : null;
}

async function isAdmin(ctx: Ctx) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  return data === true;
}

/** O Pro do próprio usuário: a data de fim, ou null se nunca teve. */
export const getMyPro = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ProGrant | null> => {
    const client = await adminClient();
    if (!client) return null;
    const { readUserGrant } = await import("./pro.server");
    try {
      return await readUserGrant(client, context.userId);
    } catch (err) {
      console.error("getMyPro failed", err);
      return null;
    }
  });

type ListResult = { ok: true; grants: ProGrants } | { ok: false; error: string };

/** Admin: o Pro de todos os usuários. */
export const listProGrants = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ListResult> => {
    if (!(await isAdmin(context))) return { ok: false, error: "Só o administrador pode ver isto." };
    const client = await adminClient();
    if (!client) return { ok: false, error: NO_KEY };
    const { readProGrants } = await import("./pro.server");
    try {
      return { ok: true, grants: await readProGrants(client) };
    } catch (err) {
      console.error("listProGrants failed", err);
      return { ok: false, error: "Não foi possível ler os planos. Tenta de novo." };
    }
  });

/** Admin: ativa (30 dias), renova (+30 dias) ou desativa o Pro de um usuário. */
export const setProGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { userId: string; action: "activate" | "renew" | "deactivate" }) =>
    z
      .object({ userId: z.string().uuid(), action: z.enum(["activate", "renew", "deactivate"]) })
      .parse(input),
  )
  .handler(async ({ context, data }): Promise<ListResult> => {
    if (!(await isAdmin(context)))
      return { ok: false, error: "Só o administrador pode fazer isto." };
    const client = await adminClient();
    if (!client) return { ok: false, error: NO_KEY };
    const { readUserGrant, writeUserGrant, readProGrants } = await import("./pro.server");
    try {
      const current = await readUserGrant(client, data.userId);
      await writeUserGrant(client, data.userId, nextUntil(data.action, current));
      return { ok: true, grants: await readProGrants(client) };
    } catch (err) {
      console.error("setProGrant failed", err);
      return { ok: false, error: "Não foi possível guardar. Tenta de novo." };
    }
  });
