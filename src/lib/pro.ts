/**
 * Pro ativado à mão pelo admin. Fica guardado num ficheiro privado (app-config/pro-users.json),
 * por isso não precisa de tabelas novas nem de SQL no Supabase.
 */
export type ProGrant = { since: string; by: string };
export type ProGrants = Record<string, ProGrant>;

/** Lê o ficheiro com tolerância: entradas estragadas são ignoradas. */
export function parseProGrants(raw: unknown): ProGrants {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ProGrants = {};
  for (const [id, g] of Object.entries(raw as Record<string, unknown>)) {
    if (!g || typeof g !== "object") continue;
    const { since, by } = g as { since?: unknown; by?: unknown };
    if (typeof since === "string" && typeof by === "string") out[id] = { since, by };
  }
  return out;
}

/** Devolve uma cópia com o Pro ligado ou desligado para o usuário. */
export function withPro(
  grants: ProGrants,
  userId: string,
  on: boolean,
  by: string,
  now = new Date(),
): ProGrants {
  const next = { ...grants };
  if (on) next[userId] = grants[userId] ?? { since: now.toISOString(), by };
  else delete next[userId];
  return next;
}
