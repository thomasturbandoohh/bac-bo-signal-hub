/**
 * Pro ativado à mão pelo admin, por 30 dias de cada vez.
 * Cada usuário com Pro tem um ficheiro vazio em app-config/pro/ cujo nome guarda a data de fim:
 * `<userId>_<fim em ms>`. A lista de ficheiros vem sempre fresca da base de dados (sem cache),
 * por isso o botão reflete logo o que o admin fez, e não é preciso SQL nem tabelas novas.
 * Quando o admin desativa, o ficheiro fica com o fim = agora: o usuário já não volta ao teste grátis.
 */
export const PRO_DAYS = 30;
const DAY = 86_400_000;

export type ProGrant = { until: number };
export type ProGrants = Record<string, ProGrant>;
export type ProAction = "activate" | "renew" | "deactivate";

const FILE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_(\d{10,16})$/i;

export const proFileName = (userId: string, until: number) => `${userId}_${Math.round(until)}`;

export function parseProFile(name: string): { userId: string; until: number } | null {
  const m = FILE.exec(name);
  return m ? { userId: m[1]!.toLowerCase(), until: Number(m[2]) } : null;
}

/** Junta os ficheiros por usuário; se houver mais de um, vale o fim mais tarde. */
export function collectGrants(names: string[]): ProGrants {
  const out: ProGrants = {};
  for (const n of names) {
    const f = parseProFile(n);
    if (!f) continue;
    const cur = out[f.userId];
    if (!cur || f.until > cur.until) out[f.userId] = { until: f.until };
  }
  return out;
}

export const isProActive = (g: ProGrant | null | undefined, now = Date.now()) =>
  !!g && g.until > now;

/** Dias inteiros de Pro que faltam (0 quando acabou). */
export const proDaysLeft = (g: ProGrant | null | undefined, now = Date.now()) =>
  g && g.until > now ? Math.ceil((g.until - now) / DAY) : 0;

/** Nova data de fim depois da ação do admin. */
export function nextUntil(
  action: ProAction,
  current: ProGrant | null | undefined,
  now = Date.now(),
) {
  if (action === "deactivate") return now;
  const base = action === "renew" && current && current.until > now ? current.until : now;
  return base + PRO_DAYS * DAY;
}
