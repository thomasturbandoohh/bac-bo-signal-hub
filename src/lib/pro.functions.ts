import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/lib/auth-middleware";
import { withPro, type ProGrant, type ProGrants } from "./pro";

const NO_KEY = "Falta a chave de servidor (service_role) para guardar o Pro.";

async function adminClient() {
  const mod = await import("./admin-client.server");
  return mod.serviceKey() ? mod.getAdminClient() : null;
}

/** O Pro do próprio usuário (null quando não tem). */
export const getMyPro = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ProGrant | null> => {
    const client = await adminClient();
    if (!client) return null;
    const { readProGrants } = await import("./pro.server");
    try {
      return (await readProGrants(client))[context.userId] ?? null;
    } catch (err) {
      console.error("getMyPro failed", err);
      return null;
    }
  });

type ListResult = { ok: true; grants: ProGrants } | { ok: false; error: string };

type Ctx = {
  supabase: import("@supabase/supabase-js").SupabaseClient<
    import("@/integrations/supabase/types").Database
  >;
  userId: string;
};

async function isAdmin(ctx: Ctx) {
  const { data } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "admin" });
  return data === true;
}

/** Admin: quem tem Pro. */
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

/** Admin: ativa ou desativa o Pro de um usuário. */
export const setProGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { userId: string; pro: boolean }) =>
    z.object({ userId: z.string().uuid(), pro: z.boolean() }).parse(input),
  )
  .handler(async ({ context, data }): Promise<ListResult> => {
    if (!(await isAdmin(context)))
      return { ok: false, error: "Só o administrador pode fazer isto." };
    const client = await adminClient();
    if (!client) return { ok: false, error: NO_KEY };
    const { readProGrants, saveProGrants } = await import("./pro.server");
    try {
      const next = withPro(await readProGrants(client), data.userId, data.pro, context.userId);
      await saveProGrants(client, next);
      return { ok: true, grants: next };
    } catch (err) {
      console.error("setProGrant failed", err);
      return { ok: false, error: "Não foi possível guardar. Tenta de novo." };
    }
  });
