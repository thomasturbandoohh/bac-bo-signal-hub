/**
 * Plano Pro: 7 dias grátis desde o cadastro; depois só com Pro, ativado pelo admin por 30 dias.
 * Pure rules (unit-tested); the database enforces the same thing in `is_approved`.
 */
export const PRO_PRICE_KZ = 5_000;
/**
 * O checkout do Pro está desligado por agora (o script docs/plano-pro.sql ainda não correu).
 * Os 7 dias grátis continuam; quando acabam, /plano mostra "Pro indisponível".
 * Para reativar: correr docs/plano-pro.sql no Supabase e mudar para true.
 */
export const PRO_AVAILABLE = false;
export const PAYMENT_ENTITY = "10116";
export const PAYMENT_REFERENCE = "956125296";
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
export const PROOF_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
];

const DAY = 86_400_000;
export const TRIAL_DAYS = 7;

export interface PlanFacts {
  plan?: string | null;
  trial_ends_at?: string | null;
  /** When the account was created; the free week counts from here if no end date was saved. */
  created_at?: string | null;
  /** Fim do Pro ativado pelo admin (ms). Quando existe, decide sozinho se é Pro. */
  pro_until?: number | null;
  /** Já teve Pro alguma vez: o teste grátis não volta. */
  trial_used?: boolean;
}

export interface PlanState {
  isPro: boolean;
  /** The free week is still running. */
  onTrial: boolean;
  /** Whole days left in the free week (0 when over). */
  trialDaysLeft: number;
  /** May use the platform: Pro, free week running, or admin. */
  hasAccess: boolean;
  /** Whole days of Pro left (0 when not Pro or no end date). */
  proDaysLeft: number;
}

export function planState(
  p: PlanFacts | null | undefined,
  isAdmin: boolean,
  now = Date.now(),
): PlanState {
  const proUntil = p?.pro_until;
  const hasUntil = typeof proUntil === "number";
  const isPro = hasUntil ? proUntil > now : p?.plan === "pro";
  const ends = p?.trial_ends_at
    ? Date.parse(p.trial_ends_at)
    : p?.created_at
      ? Date.parse(p.created_at) + TRIAL_DAYS * DAY
      : NaN;
  const left = Number.isFinite(ends) ? ends - now : 0;
  const onTrial = !isPro && !p?.trial_used && left > 0;
  return {
    isPro,
    onTrial,
    trialDaysLeft: onTrial ? Math.ceil(left / DAY) : 0,
    hasAccess: isAdmin || isPro || onTrial,
    proDaysLeft: isPro && hasUntil ? Math.ceil((proUntil - now) / DAY) : 0,
  };
}

export const formatKz = (n: number) => `${n.toLocaleString("pt-PT").replace(/\s/g, ".")} Kz`;

/** Why a proof file is refused, or null when it may be sent. */
export function proofProblem(file: { size: number; type: string; name?: string }): string | null {
  if (!proofType(file)) return "Envia uma foto (JPG, PNG) ou um PDF do comprovativo.";
  if (file.size > MAX_PROOF_BYTES) return "O ficheiro é muito grande. Máximo 5 MB.";
  if (file.size === 0) return "O ficheiro está vazio.";
  return null;
}

const EXT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
};

/**
 * The real type of a proof file. Some phones send PDFs with an empty or generic type
 * ("application/octet-stream", "application/x-pdf"), so the file extension decides then.
 */
export function proofType(file: { type: string; name?: string }): string | null {
  const t = file.type.toLowerCase();
  if (PROOF_TYPES.includes(t)) return t;
  if (t === "application/x-pdf" || t === "application/acrobat") return "application/pdf";
  if (t === "image/jpg") return "image/jpeg";
  const ext = (file.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  return EXT_TYPES[ext] ?? null;
}

/** File extension that matches the proof's real type. */
export function proofExt(type: string) {
  return Object.entries(EXT_TYPES).find(([, t]) => t === type)?.[0] ?? "jpg";
}
