import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { PAYMENT_ENTITY, PAYMENT_REFERENCE, PRO_PRICE_KZ } from "@/lib/plan";

export type CheckoutRow = Database["public"]["Tables"]["checkout_settings"]["Row"];
export type CheckoutConfig = Omit<CheckoutRow, "id" | "updated_at">;

/** QR original (cartão PayPay), usado enquanto o admin não carregar outro. */
export const DEFAULT_QR = "/pagamento-qr.png";

export const DEFAULT_CHECKOUT: CheckoutConfig = {
  title: "Bac Bo Live Pro",
  tagline: "Pagamento único",
  price_kz: PRO_PRICE_KZ,
  benefits: [
    "Sinais do robô em tempo real",
    "Estratégias, histórico e roadmap da mesa",
    "Placar de greens, reds e sequências",
    "Acesso vitalício, sem mensalidades",
  ],
  show_reference: true,
  show_qr: true,
  entity: PAYMENT_ENTITY,
  reference: PAYMENT_REFERENCE,
  holder: "Cláudio Salem",
  account: "956 125 296",
  qr_url: null,
};

const BUCKET = "checkout-assets";

/** What the checkout shows; falls back to the defaults until the admin table exists. */
export const checkoutQuery = queryOptions({
  queryKey: ["checkout_settings"],
  queryFn: async (): Promise<CheckoutConfig> => {
    const { data, error } = await supabase
      .from("checkout_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (error || !data) return DEFAULT_CHECKOUT;
    const { id: _id, updated_at: _u, ...cfg } = data;
    return cfg;
  },
  staleTime: 30_000,
});

export const qrSrc = (c: CheckoutConfig) => c.qr_url || DEFAULT_QR;

/** Problem with the admin's edits, or null when they can be saved. */
export function checkoutProblem(c: CheckoutConfig): string | null {
  if (!c.title.trim()) return "Escreve um título.";
  if (!Number.isInteger(c.price_kz) || c.price_kz <= 0) return "O preço tem de ser maior que 0.";
  if (!c.show_reference && !c.show_qr) return "Deixa pelo menos uma forma de pagamento ligada.";
  if (c.show_reference && (!c.entity.trim() || !c.reference.trim()))
    return "Preenche a entidade e a referência.";
  return null;
}

export async function saveCheckout(c: CheckoutConfig) {
  const problem = checkoutProblem(c);
  if (problem) throw new Error(problem);
  const { error } = await supabase
    .from("checkout_settings")
    .update({
      ...c,
      title: c.title.trim(),
      tagline: c.tagline.trim(),
      benefits: c.benefits.map((b) => b.trim()).filter(Boolean),
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw new Error("Não foi possível guardar. Corre o docs/plano-pro.sql no Supabase.");
}

/** Uploads a new QR image and returns its public link. */
export async function uploadCheckoutQr(file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Escolhe uma imagem (PNG ou JPG).");
  if (file.size > 3 * 1024 * 1024) throw new Error("Imagem muito grande. Máximo 3 MB.");
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `qr-${Date.now()}.${ext || "png"}`;
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error("Não foi possível carregar a imagem.");
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
