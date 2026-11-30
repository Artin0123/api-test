import { json, parseJsonOrNull, getNonEmptyString, providerFingerprint } from "./utils";
import { store } from "./storage";
import { requireAuth } from "./auth";
import { recoverKeysFromResults } from "./proxy";
import { resultsBodySchema } from "./schemas";

export async function handleGetResults(request: Request, env: any, url: URL): Promise<Response> {
  if (!(await requireAuth(request, env)))
    return json({ error: "Unauthorized" }, 401);

  const fp = getNonEmptyString(url, "fp");
  if (!fp) return json({ error: "fp (fingerprint) required" }, 400);

  const kv = store(env);
  const raw = await kv.get(`results:${fp}`);
  if (!raw) return json({ exists: false });

  const results = parseJsonOrNull(raw);
  if (!results) return json({ exists: false });
  return json({ exists: true, results });
}

/** Per-key "first recorded dead" timestamp, kept inside results:{fp} itself.
 *  A key that was already invalid in the previous upload keeps its old date;
 *  a newly failing key gets today's date; a recovered key drops out because the
 *  map is rebuilt from the current report only. Always server-computed. */
export function carryInvalidSince(prev: any, groups: any[], uploadedAt: string): Record<string, string> {
  const prevMap = prev && typeof prev.invalid_since === "object" && prev.invalid_since ? prev.invalid_since : {};
  const today = `${uploadedAt.slice(0, 10)}T00:00:00.000Z`;
  const entries: [string, string][] = [];
  for (const group of groups || []) {
    if (!group || !Array.isArray(group.api_keys)) continue;
    for (const raw of group.api_keys) {
      const key = typeof raw === "string" ? raw.trim() : "";
      if (!key) continue;
      const old = Object.prototype.hasOwnProperty.call(prevMap, key) ? prevMap[key] : null;
      entries.push([key, typeof old === "string" && old ? old : today]);
    }
  }
  return Object.fromEntries(entries);
}

export async function handlePostResults(request: Request, env: any): Promise<Response> {
  if (!(await requireAuth(request, env)))
    return json({ error: "Unauthorized" }, 401);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const parsed = resultsBodySchema.safeParse(body);
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message || "Invalid results schema" }, 400);
  }
  const validData = parsed.data;
  const { provider_type, api_base } = validData;

  const fp = await providerFingerprint(provider_type.trim(), api_base.trim());
  const kv = store(env);
  const uploaded_at = new Date().toISOString();
  const payload = {
    ...validData,
    uploaded_at,
    invalid_since: carryInvalidSince(
      parseJsonOrNull(await kv.get(`results:${fp}`)),
      validData.invalid_groups,
      uploaded_at,
    ),
  };
  await kv.put(`results:${fp}`, JSON.stringify(payload));

  let recovered = 0;
  try {
    recovered = await recoverKeysFromResults(env, fp, validData.valid_keys || []);
  } catch (err) {
    console.error("key_state recovery failed", err);
  }

  return json({
    ok: true,
    fingerprint: fp,
    keys_recovered: recovered,
  });
}
