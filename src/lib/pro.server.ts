import type { getAdminClient } from "./admin-client.server";
import { parseProGrants, type ProGrants } from "./pro";

type Admin = ReturnType<typeof getAdminClient>;

const BUCKET = "app-config";
const PATH = "pro-users.json";

/** Lê quem tem Pro. Ficheiro em falta = ninguém; qualquer outro erro é lançado (para nunca apagar a lista). */
export async function readProGrants(admin: Admin): Promise<ProGrants> {
  const { data, error } = await admin.storage.from(BUCKET).download(PATH);
  if (error) {
    const e = error as { message?: string; statusCode?: string | number; status?: number };
    const missing =
      String(e.statusCode ?? e.status ?? "") === "404" ||
      /not.?found|does not exist/i.test(e.message ?? "");
    if (missing) return {};
    throw new Error(`storage:${e.message ?? "download_failed"}`);
  }
  try {
    return parseProGrants(JSON.parse(await data.text()));
  } catch {
    throw new Error("storage:invalid_json");
  }
}

export async function saveProGrants(admin: Admin, grants: ProGrants): Promise<void> {
  await admin.storage.createBucket(BUCKET, { public: false }).catch(() => undefined);
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(PATH, new Blob([JSON.stringify(grants)], { type: "application/json" }), {
      upsert: true,
      cacheControl: "0",
    });
  if (error) throw new Error(`storage:${error.message}`);
}
