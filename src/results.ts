import { json, parseJsonOrNull, getNonEmptyString, providerFingerprint } from "./utils";
import { store } from "./storage";
import { requireAuth } from "./auth";
import { syncDeadKeysFromResults } from "./dead-keys";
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

export function expandInvalidGroups(groups: any[]): any[] {
  const out: any[] = [];
  for (const group of groups || []) {
    if (!group || !Array.isArray(group.api_keys)) continue;
    for (const api_key of group.api_keys) {
      if (typeof api_key !== "string" || !api_key.trim()) continue;
      out.push({
        api_key,
        error_code: group.error_code ?? null,
        error_reason: group.error_reason,
        error_detail: group.error_detail ?? null,
      });
    }
  }
  return out;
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
  const payload = { ...validData, uploaded_at: new Date().toISOString() };
  await kv.put(`results:${fp}`, JSON.stringify(payload));

  let synced = { added: 0, removed: 0, updated: 0 };
  try {
    synced = await syncDeadKeysFromResults(
      kv,
      fp,
      api_base.trim(),
      validData.valid_keys || [],
      expandInvalidGroups(validData.invalid_groups),
      payload.uploaded_at,
    );
  } catch (err) {
    console.error("dead key sync failed", err);
  }

  let recovered = 0;
  try {
    recovered = await recoverKeysFromResults(env, fp, validData.valid_keys || []);
  } catch (err) {
    console.error("key_state recovery failed", err);
  }

  return json({
    ok: true,
    fingerprint: fp,
    dead_keys_added: synced.added,
    dead_keys_removed: synced.removed,
    dead_keys_updated: synced.updated,
    keys_recovered: recovered,
  });
}
