import { json, parseJsonOrNull } from "./utils";
import { store } from "./storage";
import { requireAuth } from "./auth";
import { SETTINGS_KEY, providerFpEntries, providerKeys } from "./settings";

function hostOf(apiBase: string, alias: unknown): string {
  try {
    const host = new URL(apiBase).hostname;
    if (host) return host;
  } catch {
    // fall through to alias
  }
  return typeof alias === "string" ? alias.trim() : "";
}

/** Dead keys are a read-only projection of `results:{fp}`: every key listed in
 *  an invalid group that is still configured on its card. Nothing is stored. */
export async function handleGetDeadKeys(request: Request, env: any): Promise<Response> {
  if (!(await requireAuth(request, env)))
    return json({ error: "Unauthorized" }, 401);

  const kv = store(env);
  const settings = parseJsonOrNull(await kv.get(SETTINGS_KEY));
  const providers = Array.isArray(settings?.providers) ? settings.providers : [];

  // Cards sharing an fp share one results file; the first card wins.
  const cards = new Map<string, { provider: any; apiBase: string; keys: Set<string> }>();
  for (const { provider, apiBase, fp } of await providerFpEntries(providers)) {
    const card = cards.get(fp);
    if (card) {
      for (const k of providerKeys(provider)) card.keys.add(k);
    } else {
      cards.set(fp, { provider, apiBase, keys: new Set(providerKeys(provider)) });
    }
  }

  const fps = [...cards.keys()];
  const raws = await Promise.all(fps.map((fp) => kv.get(`results:${fp}`)));

  const dead_keys: any[] = [];
  fps.forEach((fp, i) => {
    const results = parseJsonOrNull(raws[i]);
    if (!results || !Array.isArray(results.invalid_groups)) return;
    const { provider, apiBase, keys } = cards.get(fp)!;
    const provider_host = hostOf(apiBase, provider.alias);
    const seen = new Set<string>();
    for (const group of results.invalid_groups) {
      if (!group || !Array.isArray(group.api_keys)) continue;
      for (const raw of group.api_keys) {
        const api_key = typeof raw === "string" ? raw.trim() : "";
        if (!api_key || seen.has(api_key) || !keys.has(api_key)) continue;
        seen.add(api_key);
        const recorded = results.invalid_since?.[api_key];
        const since = typeof recorded === "string" && recorded ? recorded : results.uploaded_at;
        dead_keys.push({
          id: `${fp}:${api_key}`,
          fp,
          provider_host,
          api_key,
          error_code: group.error_code ?? null,
          error_detail: group.error_detail ?? null,
          error_message: group.error_reason ?? null,
          expired_at: since,
          created_at: since,
        });
      }
    }
  });

  return json({ ok: true, dead_keys });
}
