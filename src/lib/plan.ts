/**
 * Plano Pro: 7 dias grátis depois da aprovação, depois Pro vitalício pago por referência ou QR.
 * Pure rules (unit-tested); the database enforces the same thing in `is_approved`.
 */
export const PRO_PRICE_KZ = 10_000;
export const PAYMENT_ENTITY = "956125296";
export const PAYMENT_REFERENCE = "10116";
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
export const PROOF_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "application/pdf",
];

const DAY = 86_400_000;

export interface PlanFacts {
  plan?: string | null;
  trial_ends_at?: string | null;
}

export interface PlanState {
  isPro: boolean;
  /** The free week is still running. */
  onTrial: boolean;
  /** Whole days left in the free week (0 when over). */
  trialDaysLeft: number;
  /** May use the platform: Pro, free week running, or admin. */
  hasAccess: boolean;
}

export function planState(
  p: PlanFacts | null | undefined,
  isAdmin: boolean,
  now = Date.now(),
): PlanState {
  const isPro = p?.plan === "pro";
  const ends = p?.trial_ends_at ? Date.parse(p.trial_ends_at) : NaN;
  const left = Number.isFinite(ends) ? ends - now : 0;
  const onTrial = !isPro && left > 0;
  return {
    isPro,
    onTrial,
    trialDaysLeft: onTrial ? Math.ceil(left / DAY) : 0,
    hasAccess: isAdmin || isPro || onTrial,
  };
}

export const formatKz = (n: number) => `${n.toLocaleString("pt-PT").replace(/\s/g, ".")} Kz`;

/** Why a proof file is refused, or null when it may be sent. */
export function proofProblem(file: { size: number; type: string }): string | null {
  if (!PROOF_TYPES.includes(file.type))
    return "Envia uma foto (JPG, PNG) ou um PDF do comprovativo.";
  if (file.size > MAX_PROOF_BYTES) return "O ficheiro é muito grande. Máximo 5 MB.";
  if (file.size === 0) return "O ficheiro está vazio.";
  return null;
}
