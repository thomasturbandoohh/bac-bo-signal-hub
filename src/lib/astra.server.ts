import type { getAdminClient } from "./admin-client.server";
import { parseUsage, type AstraMessage, type AstraUsage } from "./astra";

type Admin = ReturnType<typeof getAdminClient>;

/** Private bucket the platform already uses for server config; one file per member. */
const BUCKET = "app-config";
const pathFor = (userId: string) => `astra/${userId}.json`;

const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const AI_MODEL = "google/gemini-3.5-flash";

export async function readUsage(admin: Admin, userId: string): Promise<AstraUsage> {
  const { data } = await admin.storage.from(BUCKET).download(pathFor(userId));
  if (!data) return parseUsage(null);
  try {
    return parseUsage(JSON.parse(await data.text()));
  } catch {
    return parseUsage(null);
  }
}

export async function saveUsage(admin: Admin, userId: string, usage: AstraUsage): Promise<void> {
  await admin.storage.createBucket(BUCKET, { public: false }).catch(() => undefined);
  const { error } = await admin.storage
    .from(BUCKET)
    .upload(pathFor(userId), new Blob([JSON.stringify(usage)], { type: "application/json" }), {
      upsert: true,
    });
  if (error) throw new Error(`storage:${error.message}`);
}

export class AstraAiError extends Error {
  constructor(public code: "missing_ai_key" | "rate_limited" | "no_credits" | "ai_failed") {
    super(code);
  }
}

/** Asks the model, with Google search available for current facts. */
export async function askAstra(system: string, history: AstraMessage[]): Promise<string> {
  const key = process.env["LOVABLE_API_KEY"];
  if (!key) throw new AstraAiError("missing_ai_key");
  const res = await fetch(AI_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: AI_MODEL,
      reasoning_effort: "low",
      messages: [
        { role: "system", content: system },
        ...history.map((m) => ({ role: m.role, content: m.content })),
      ],
      tools: [{ google_search: {} }],
    }),
  });
  if (res.status === 429) throw new AstraAiError("rate_limited");
  if (res.status === 402) throw new AstraAiError("no_credits");
  if (!res.ok) {
    console.error("astra ai failed", res.status, await res.text().catch(() => ""));
    throw new AstraAiError("ai_failed");
  }
  const body = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
  };
  const text = body.choices?.[0]?.message?.content?.trim();
  if (!text) throw new AstraAiError("ai_failed");
  return text;
}
