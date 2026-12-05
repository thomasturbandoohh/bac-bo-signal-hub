import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { proofExt, proofProblem, proofType } from "./plan";

export type PaymentRequest = Database["public"]["Tables"]["payment_requests"]["Row"];
export type PaymentMethod = "referencia" | "qr";

const BUCKET = "payment-proofs";

/** The signed-in user's latest payment request (to show "em análise" or "recusado"). */
export const myPaymentQuery = (userId: string) =>
  queryOptions({
    queryKey: ["my-payment", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_requests")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    // While a proof is under review the page notices the admin's answer by itself.
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

/** Admin inbox: every payment request, newest first (RLS shows admins all rows). */
export const allPaymentsQuery = queryOptions({
  queryKey: ["admin", "payments"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("payment_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return data;
  },
  refetchInterval: 10_000,
  refetchIntervalInBackground: false,
  staleTime: 5_000,
});

/** Uploads the proof to the user's private folder and opens a pending request. */
export async function sendPaymentProof(
  userId: string,
  method: PaymentMethod,
  file: File,
  amount: number,
) {
  const problem = proofProblem(file);
  if (problem) throw new Error(problem);
  const type = proofType(file)!;
  const path = `${userId}/${Date.now()}.${proofExt(type)}`;
  const up = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: type, upsert: false });
  if (up.error) {
    console.error("Payment proof upload failed", up.error);
    const msg = up.error.message.toLowerCase();
    if (msg.includes("bucket not found"))
      throw new Error(
        "O envio ainda não está ativo. O administrador precisa de correr o docs/plano-pro.sql.",
      );
    if (msg.includes("mime") || msg.includes("type"))
      throw new Error("Este tipo de ficheiro não é aceite. Envia uma foto ou um PDF.");
    if (msg.includes("size") || msg.includes("large"))
      throw new Error("O ficheiro é muito grande. Máximo 5 MB.");
    throw new Error("Não foi possível enviar o comprovativo. Tenta de novo.");
  }
  const { error } = await supabase
    .from("payment_requests")
    .insert({ user_id: userId, method, amount, proof_path: path });
  if (error) {
    if (error.code === "23505") throw new Error("Já tens um comprovativo em análise.");
    console.error("Payment request insert failed", error);
    await supabase.storage.from(BUCKET).remove([path]);
    throw new Error("Não foi possível registar o pagamento. Tenta de novo.");
  }
}

/** Short-lived link so the admin can open a proof from the private bucket. */
export async function proofUrl(path: string) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 10 * 60);
  if (error) throw new Error("Não foi possível abrir o comprovativo.");
  return data.signedUrl;
}

export async function reviewPayment(id: string, approve: boolean) {
  const { error } = await supabase.rpc("review_payment", { _id: id, _approve: approve });
  if (error) throw new Error(error.message || "Não foi possível guardar a decisão.");
}
