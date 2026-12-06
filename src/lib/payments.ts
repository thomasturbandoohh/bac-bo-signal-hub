import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * O checkout do Pro vive num site separado (com banco próprio), para o robô não precisar
 * de tabelas de pagamento. O robô fala com ele com o token de sessão do utilizador.
 */
export const CHECKOUT_URL = "https://bacbo-proof-bridge.lovable.app";

export type PaymentStatus = "none" | "pending" | "approved" | "rejected";
export type ProStatus = { status: PaymentStatus; pro: boolean };

export type PaymentRequest = {
  id: string;
  user_id: string;
  email: string | null;
  name: string | null;
  method: string;
  status: PaymentStatus;
  note: string | null;
  created_at: string;
  updated_at: string;
  receipt_url: string | null;
};

export type ProUser = {
  user_id: string;
  pro: boolean;
  source: "payment" | "manual" | null;
  since: string | null;
};

async function sessionToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sessão expirada. Entra de novo.");
  return token;
}

async function checkoutFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await sessionToken();
  const res = await fetch(`${CHECKOUT_URL}${path}`, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
    },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const code = (body as { error?: string } | null)?.error ?? "";
    if (res.status === 401) throw new Error("Sessão expirada. Entra de novo.");
    if (res.status === 403) throw new Error("Só o administrador pode fazer isto.");
    if (code === "not_found_or_already_reviewed") throw new Error("Este pedido já foi analisado.");
    throw new Error("O checkout não respondeu. Tenta de novo.");
  }
  return body as T;
}

/** O estado Pro do utilizador no checkout (null quando o checkout não responde). */
export async function fetchMyProStatus(): Promise<ProStatus | null> {
  try {
    const r = await checkoutFetch<{ status?: string; pro?: boolean }>("/api/public/pro-status");
    const s = r.status;
    return {
      status: s === "pending" || s === "approved" || s === "rejected" ? s : "none",
      pro: r.pro === true,
    };
  } catch (err) {
    console.error("Checkout pro-status failed", err);
    return null;
  }
}

/** Abre o checkout numa nova aba; o token vai no fragmento (#), que nunca chega a servidores. */
export async function openCheckout() {
  // Abrir a aba primeiro (bloqueadores de pop-up), depois apontá-la para o checkout.
  const win = window.open("", "_blank");
  try {
    const token = await sessionToken();
    const back = `${window.location.origin}/plano`;
    const url = `${CHECKOUT_URL}/?return=${encodeURIComponent(back)}#token=${encodeURIComponent(token)}`;
    if (win) win.location.href = url;
    else window.location.href = url;
  } catch (err) {
    win?.close();
    throw err;
  }
}

/** Caixa do admin: todos os pedidos de pagamento, os mais recentes primeiro. */
export const allPaymentsQuery = queryOptions({
  queryKey: ["admin", "payments"],
  queryFn: async () =>
    (await checkoutFetch<{ payments: PaymentRequest[] }>("/api/public/admin/payments")).payments,
  refetchInterval: 10_000,
  refetchIntervalInBackground: false,
  staleTime: 5_000,
});

export async function reviewPayment(id: string, approve: boolean) {
  await checkoutFetch("/api/public/admin/payments/review", {
    method: "POST",
    body: JSON.stringify({ id, approve }),
  });
}

export const PRO_USERS_PATH = "/api/public/admin/pro";
export const PRO_GRANT_PATH = "/api/public/admin/pro";

/** Estado Pro de todos os utilizadores (para a lista do admin e o card do usuário). */
export const proUsersQuery = queryOptions({
  queryKey: ["admin", "pro-users"],
  queryFn: async () => {
    const r = await checkoutFetch<{ users: ProUser[] }>(PRO_USERS_PATH);
    return new Map(r.users.map((u) => [u.user_id, u]));
  },
  refetchInterval: 15_000,
  refetchIntervalInBackground: false,
  staleTime: 5_000,
});

/** O admin ativa ou retira o Pro de um utilizador à mão. */
export async function setUserPro(userId: string, pro: boolean) {
  await checkoutFetch(PRO_GRANT_PATH, {
    method: "POST",
    body: JSON.stringify({ user_id: userId, pro }),
  });
}
