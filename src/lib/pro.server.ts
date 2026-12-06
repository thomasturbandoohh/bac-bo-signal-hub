import type { getAdminClient } from "./admin-client.server";
import { collectGrants, parseProFile, proFileName, type ProGrant, type ProGrants } from "./pro";

type Admin = ReturnType<typeof getAdminClient>;

const BUCKET = "app-config";
const DIR = "pro";
const PAGE = 1000;

/** Nomes dos ficheiros em app-config/pro (opcionalmente só os de um usuário). */
async function listNames(admin: Admin, search?: string): Promise<string[]> {
  const names: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage
      .from(BUCKET)
      .list(DIR, { limit: PAGE, offset, ...(search ? { search } : {}) });
    if (error) {
      if (/not.?found/i.test(error.message)) return names;
      throw new Error(`storage:${error.message}`);
    }
    names.push(...(data ?? []).map((f) => f.name));
    if (!data || data.length < PAGE) return names;
  }
}

export async function readProGrants(admin: Admin): Promise<ProGrants> {
  return collectGrants(await listNames(admin));
}

export async function readUserGrant(admin: Admin, userId: string): Promise<ProGrant | null> {
  return collectGrants(await listNames(admin, userId))[userId.toLowerCase()] ?? null;
}

/** Grava a nova data de fim do usuário e apaga os ficheiros antigos dele. */
export async function writeUserGrant(admin: Admin, userId: string, until: number): Promise<void> {
  await admin.storage.createBucket(BUCKET, { public: false }).catch(() => undefined);
  const id = userId.toLowerCase();
  const name = proFileName(id, until);
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(`${DIR}/${name}`, new Blob(["{}"], { type: "application/json" }), { upsert: true });
  if (error) throw new Error(`storage:${error.message}`);
  const old = (await listNames(admin, id)).filter(
    (n) => n !== name && parseProFile(n)?.userId === id,
  );
  if (old.length) await admin.storage.from(BUCKET).remove(old.map((n) => `${DIR}/${n}`));
}
