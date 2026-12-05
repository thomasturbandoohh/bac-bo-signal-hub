import { queryOptions } from "@tanstack/react-query";
import type { Database } from "@/integrations/supabase/types";
import { PAYMENT_ENTITY, PAYMENT_REFERENCE, PRO_PRICE_KZ } from "@/lib/plan";

export type CheckoutRow = Database["public"]["Tables"]["checkout_settings"]["Row"];
export type CheckoutConfig = Omit<CheckoutRow, "id" | "updated_at">;

/** QR do cartão PayPay. */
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

/** O checkout é fixo: mostra sempre estes dados. */
export const checkoutQuery = queryOptions({
  queryKey: ["checkout_settings", "fixed"],
  queryFn: async (): Promise<CheckoutConfig> => DEFAULT_CHECKOUT,
  initialData: DEFAULT_CHECKOUT,
  staleTime: Infinity,
});

export const qrSrc = (c: CheckoutConfig) => c.qr_url || DEFAULT_QR;
