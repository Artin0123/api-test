import { json, parseJsonOrNull } from "./utils";
import { store, StorageAdapter } from "./storage";
import { requireAuth } from "./auth";
import { SETTINGS_KEY, providerFpEntries, providerKeys } from "./settings";

export const DEAD_KEYS_KEY = "dead_keys";

export async function readDeadKeys(kv: StorageAdapter): Promise<any[]> {
  const parsed = parseJsonOrNull(await kv.get(DEAD_KEYS_KEY));
  return Array.isArray(parsed) ? parsed : [];
}

export function normalizeErrorCode(value: any): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** error_detail is deduped per fp + error_code — stored only once per group. */
export function deadKeyScope(rec: any): string {
  return typeof rec?.fp === "string" ? rec.fp.trim() : "";
}

export function sameDedupGroup(a: any, b: any): boolean {
  return (
    deadKeyScope(a) === deadKeyScope(b) &&
    normalizeErrorCode(a?.error_code) === normalizeErrorCode(b?.error_code)
  );
}

/** Hand error_detail from removed records to a remaining sibling in the same
 *  host+code group. */
export function rebalanceErrorDetail(removed: any[], remaining: any[]): void {
  for (const gone of removed) {
    if (!gone || !gone.error_detail) continue;
    if (remaining.some((r) => r && r.error_detail && sameDedupGroup(r, gone))) {
      continue;
    }
    const heir = remaining.find(
      (r) => r && !r.error_detail && sameDedupGroup(r, gone),
    );
    if (heir) heir.error_detail = gone.error_detail;
  }
}

/** error_detail must be a flat-ish key-value object; anything else is dropped. */
export function normalizeErrorDetail(value: any): Record<string, string> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (v === null || v === undefined) continue;
    out[k] = typeof v === "object" ? JSON.stringify(v) : String(v);
  }
  return Object.keys(out).length ? out : null;
}

/** Flatten a result record into the stored error_detail shape. */
export function extractRecordDetail(rec: any): Record<string, string> | null {
  if (!rec) return null;
  const detail = normalizeErrorDetail(rec.error_detail);
  if (detail) return detail;
  if (rec.error_reason) return { message: String(rec.error_reason) };
  return null;
}

/** Compare normalized error_detail objects by sorted keys so insertion order
 *  cannot trigger a false "updated" write. */
export function areErrorDetailsEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (typeof a !== "object" || typeof b !== "object") return false;
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) return false;
  for (let i = 0; i < keysA.length; i++) {
    const k = keysA[i];
    if (k !== keysB[i]) return false;
    if (String(a[k]) !== String(b[k])) return false;
  }
  return true;
}

/** Build lookup sets of configured keys keyed by card fingerprint `fp`. */
export async function configuredKeysIndex(providers: any[]): Promise<Map<string, Set<string>>> {
  const byFp = new Map<string, Set<string>>();
  for (const { provider: p, fp } of await providerFpEntries(providers)) {
    const keys = providerKeys(p);
    let fpSet = byFp.get(fp);
    if (!fpSet) {
      fpSet = new Set<string>();
      byFp.set(fp, fpSet);
    }
    for (const k of keys) fpSet.add(k);
  }
  return byFp;
}

/** Drop dead_keys entries whose card (fp) was deleted or whose key was removed
 *  from 来源管理, returning null if nothing changed so saves avoid empty writes. */
export async function pruneDeadKeysForSettings(rawDeadKeys: any, providers: any[]): Promise<any[] | null> {
  const list = parseJsonOrNull(rawDeadKeys);
  if (!Array.isArray(list) || !list.length) return null;
  const byFp = await configuredKeysIndex(providers);
  const kept: any[] = [];
  const removed: any[] = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const key = typeof r.api_key === "string" ? r.api_key.trim() : "";
    const recFp = typeof r.fp === "string" ? r.fp.trim() : "";
    const configured = !!(recFp && key && byFp.get(recFp)?.has(key));
    if (configured) kept.push(r);
    else removed.push(r);
  }
  if (!removed.length) return null;
  rebalanceErrorDetail(removed, kept);
  return kept;
}

/** Reconcile dead_keys for one provider `fp` against a fresh test upload and 来源管理. */
export async function syncDeadKeysFromResults(
  kv: StorageAdapter,
  fp: string,
  api_base: string,
  validKeys: any[],
  invalidRecords: any[],
  uploadedAt: string,
): Promise<{ added: number; removed: number; updated: number }> {
  const none = { added: 0, removed: 0, updated: 0 };

  let provider_host: string;
  try {
    provider_host = new URL(api_base).hostname;
  } catch {
    return none;
  }
  if (!provider_host) return none;

  const [rawDeadKeys, rawSettings] = await Promise.all([
    kv.get(DEAD_KEYS_KEY),
    kv.get(SETTINGS_KEY),
  ]);
  let list = parseJsonOrNull(rawDeadKeys);
  if (!Array.isArray(list)) list = [];

  const settingsParsed = parseJsonOrNull(rawSettings);
  const settingsAvailable =
    !!rawSettings &&
    !!settingsParsed &&
    typeof settingsParsed === "object" &&
    !Array.isArray(settingsParsed);
  const byFp = settingsAvailable
    ? await configuredKeysIndex(settingsParsed.providers)
    : new Map<string, Set<string>>();
  const configuredKeysForFp = byFp.get(fp) || new Set<string>();

  const recovered = new Set(
    (Array.isArray(validKeys) ? validKeys : [])
      .filter((k) => typeof k === "string")
      .map((k) => k.trim())
      .filter(Boolean),
  );

  const invList = Array.isArray(invalidRecords) ? invalidRecords : [];
  const invMap = new Map<string, any>();
  const newGroupDetails = new Map<number | null, Record<string, string>>();

  for (const rec of invList) {
    if (!rec || typeof rec.api_key !== "string" || !rec.api_key.trim()) continue;
    const key = rec.api_key.trim();
    invMap.set(key, rec);

    const code = normalizeErrorCode(rec.error_code);
    if (!newGroupDetails.has(code)) {
      const d = extractRecordDetail(rec);
      if (d) newGroupDetails.set(code, d);
    }
  }

  const keep: any[] = [];
  const dropped: any[] = [];
  for (const r of list) {
    if (!r) continue;
    const key = typeof r.api_key === "string" ? r.api_key.trim() : "";
    const recFp = typeof r.fp === "string" ? r.fp.trim() : "";
    if (recFp !== fp) {
      keep.push(r);
      continue;
    }
    const isRecovered = key && recovered.has(key);
    const isRemovedFromSettings =
      settingsAvailable && (!key || !configuredKeysForFp.has(key));
    if (isRecovered || isRemovedFromSettings) dropped.push(r);
    else keep.push(r);
  }
  if (dropped.length) rebalanceErrorDetail(dropped, keep);

  let codeUpdates = 0;
  let detailUpdates = 0;

  // Stage 1: migrate error_code per key within this provider `fp`.
  for (let i = 0; i < keep.length; i++) {
    const r = keep[i];
    if (!r || r.fp !== fp) continue;

    const recKey = typeof r.api_key === "string" ? r.api_key.trim() : "";
    if (!recKey) continue;
    const newRec = invMap.get(recKey);
    if (!newRec) continue;

    const nextCode = normalizeErrorCode(newRec.error_code);
    if (normalizeErrorCode(r.error_code) === nextCode) continue;

    if (r.error_detail) {
      const heir = keep.find(
        (other, oi) =>
          oi !== i && other && !other.error_detail && sameDedupGroup(other, r),
      );
      if (heir) heir.error_detail = r.error_detail;
    }
    r.error_code = nextCode;
    r.error_detail = null;
    codeUpdates++;
  }

  // Stage 2: one holder per (fp, code); refresh from this upload's detail.
  const fpCodes = new Set<number | null>();
  for (const r of keep) {
    if (r && r.fp === fp) {
      fpCodes.add(normalizeErrorCode(r.error_code));
    }
  }

  for (const code of fpCodes) {
    const siblings = keep.filter(
      (r) => r && r.fp === fp && normalizeErrorCode(r.error_code) === code,
    );
    if (!siblings.length) continue;

    const holder = siblings.find((s) => s.error_detail) || siblings[0];
    for (const s of siblings) {
      if (s !== holder && s.error_detail) s.error_detail = null;
    }

    if (newGroupDetails.has(code)) {
      const fresh = newGroupDetails.get(code)!;
      if (!areErrorDetailsEqual(holder.error_detail, fresh)) {
        holder.error_detail = fresh;
        detailUpdates++;
      }
    }
  }

  const listNext = keep;
  const removed = dropped.length;
  let added = 0;

  const expired_at = `${String(uploadedAt).slice(0, 10)}T00:00:00.000Z`;
  const known = new Set<string>();
  for (const r of listNext) {
    if (r && r.fp === fp && typeof r.api_key === "string" && r.api_key.trim()) {
      known.add(r.api_key.trim());
    }
  }

  for (const rec of invList) {
    if (!rec || typeof rec.api_key !== "string" || !rec.api_key.trim()) continue;
    const api_key = rec.api_key.trim();
    if (known.has(api_key)) continue;
    if (settingsAvailable && !configuredKeysForFp.has(api_key)) continue;

    const error_code = normalizeErrorCode(rec.error_code);
    const hasHolder = listNext.some(
      (r) => r && r.error_detail && sameDedupGroup(r, { fp, provider_host, error_code }),
    );
    const error_detail = hasHolder
      ? null
      : newGroupDetails.get(error_code) || extractRecordDetail(rec);

    listNext.push({
      id: crypto.randomUUID(),
      fp,
      provider_host,
      api_key,
      expired_at,
      error_code,
      error_detail,
      created_at: uploadedAt,
    });
    known.add(api_key);
    added++;
  }

  const updated = codeUpdates + detailUpdates;
  if (added || removed || updated) {
    await kv.put(DEAD_KEYS_KEY, JSON.stringify(listNext));
  }
  return { added, removed, updated };
}

export async function handleGetDeadKeys(request: Request, env: any): Promise<Response> {
  if (!(await requireAuth(request, env)))
    return json({ error: "Unauthorized" }, 401);
  const kv = store(env);
  return json({ ok: true, dead_keys: await readDeadKeys(kv) });
}

export async function collectDeleteIds(request: Request, url: URL): Promise<{ ids: string[]; invalidJson: boolean }> {
  const ids: string[] = [];
  const seen = new Set<string>();
  const add = (v: any) => {
    if (typeof v !== "string") return;
    const t = v.trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    ids.push(t);
  };
  for (const v of url.searchParams.getAll("id")) add(v);

  let text = "";
  try {
    text = (await request.text()).trim();
  } catch {
    // Empty or unreadable body
  }

  if (text) {
    let body: any;
    try {
      body = JSON.parse(text);
    } catch {
      return { ids, invalidJson: true };
    }
    if (Array.isArray(body?.ids)) body.ids.forEach(add);
    else if (typeof body?.id === "string") add(body.id);
  }

  return { ids, invalidJson: false };
}

export async function handleDeleteDeadKey(request: Request, env: any, url: URL): Promise<Response> {
  if (!(await requireAuth(request, env)))
    return json({ error: "Unauthorized" }, 401);

  const { ids, invalidJson } = await collectDeleteIds(request, url);
  if (invalidJson) return json({ error: "Invalid JSON" }, 400);
  if (!ids.length) return json({ error: "id required" }, 400);

  const kv = store(env);
  const list = await readDeadKeys(kv);
  const idSet = new Set(ids);
  const removed: any[] = [];
  const next: any[] = [];
  for (const r of list) {
    if (r && idSet.has(r.id)) removed.push(r);
    else next.push(r);
  }
  if (!removed.length) return json({ error: "Not Found" }, 404);

  rebalanceErrorDetail(removed, next);

  await kv.put(DEAD_KEYS_KEY, JSON.stringify(next));
  return json({ ok: true, deleted: removed.length, dead_keys: next });
}
