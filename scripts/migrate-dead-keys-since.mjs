#!/usr/bin/env node
/**
 * One-time migration: carry the old `dead_keys` first-failure dates into
 * `results:{fp}.invalid_since`, so "失效时间" keeps its history after the
 * dead_keys → derived-view refactor (docs/decision-1130.md §2.1).
 *
 * Run it AFTER deploying the new version and BEFORE deleting `dead_keys`,
 * while no inspection (async_test_keys.py) is running.
 *
 *   D1 :  node scripts/migrate-dead-keys-since.mjs --d1 <DB名称>            # dry run
 *         node scripts/migrate-dead-keys-since.mjs --d1 <DB名称> --apply    # write
 *   KV :  node scripts/migrate-dead-keys-since.mjs --kv <KV_ID> [--apply]
 *
 *   --apply           actually write (a backup is always written first)
 *   --drop-dead-keys  after a successful --apply, delete the old `dead_keys` key
 *   --local           target the local Wrangler state instead of --remote
 *
 * Safe to re-run: for every currently invalid key it keeps the EARLIEST of the
 * old dead_keys date and any invalid_since already stored.
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEAD_KEYS_KEY = "dead_keys";
const RESULTS_PREFIX = "results:";
const SQL_CHUNK_KEYS = 400; // keeps each D1 statement far below its size limit

// ── pure logic (unit-tested) ────────────────────────────────────────────────

function parseJson(raw) {
  if (raw == null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Date used when no history exists: the upload day, midnight UTC (same shape
 *  the Worker writes in carryInvalidSince). */
function dayOf(iso) {
  const s = typeof iso === "string" ? iso : "";
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? `${s.slice(0, 10)}T00:00:00.000Z` : null;
}

function earliest(a, b) {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) <= Date.parse(b) ? a : b;
}

/**
 * @param results     parsed results:{fp} object
 * @param oldRecords  old dead_keys records belonging to this fp
 * @returns { map, fromOld, fromExisting, defaulted }
 */
export function buildInvalidSince(results, oldRecords) {
  const oldDates = new Map();
  for (const r of oldRecords || []) {
    const key = typeof r?.api_key === "string" ? r.api_key.trim() : "";
    const date = dayOf(r?.expired_at) || dayOf(r?.created_at);
    if (key && date) oldDates.set(key, earliest(oldDates.get(key), date));
  }
  const existing =
    results && typeof results.invalid_since === "object" && results.invalid_since
      ? results.invalid_since
      : {};
  const fallback = dayOf(results?.uploaded_at) || dayOf(new Date().toISOString());

  const entries = [];
  const stats = { fromOld: 0, fromExisting: 0, defaulted: 0 };
  const seen = new Set();
  for (const group of results?.invalid_groups || []) {
    if (!group || !Array.isArray(group.api_keys)) continue;
    for (const raw of group.api_keys) {
      const key = typeof raw === "string" ? raw.trim() : "";
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const old = oldDates.get(key) || null;
      const cur =
        Object.prototype.hasOwnProperty.call(existing, key) &&
        typeof existing[key] === "string" &&
        existing[key]
          ? existing[key]
          : null;
      const date = earliest(old, cur);
      if (date) {
        if (date === old) stats.fromOld++;
        else stats.fromExisting++;
        entries.push([key, date]);
      } else {
        stats.defaulted++;
        entries.push([key, fallback]);
      }
    }
  }
  return { map: Object.fromEntries(entries), ...stats };
}

/** rows: [{ k, v }] holding `dead_keys` and every `results:*`. */
export function buildPlan(rows) {
  const byKey = new Map(rows.map((r) => [r.k, r.v]));
  const oldList = parseJson(byKey.get(DEAD_KEYS_KEY));
  const oldRecords = Array.isArray(oldList) ? oldList : [];
  const oldByFp = new Map();
  for (const r of oldRecords) {
    const fp = typeof r?.fp === "string" ? r.fp.trim() : "";
    if (!fp) continue;
    if (!oldByFp.has(fp)) oldByFp.set(fp, []);
    oldByFp.get(fp).push(r);
  }

  const updates = [];
  const skipped = [];
  const usedFps = new Set();
  for (const [k, v] of byKey) {
    if (!k.startsWith(RESULTS_PREFIX)) continue;
    const fp = k.slice(RESULTS_PREFIX.length);
    const results = parseJson(v);
    if (!results || typeof results !== "object" || !Array.isArray(results.invalid_groups)) {
      skipped.push({ fp, reason: "unparseable or no invalid_groups" });
      continue;
    }
    usedFps.add(fp);
    const built = buildInvalidSince(results, oldByFp.get(fp));
    const before = JSON.stringify(results.invalid_since ?? null);
    if (before === JSON.stringify(built.map)) {
      skipped.push({ fp, reason: "already up to date" });
      continue;
    }
    updates.push({ fp, results, ...built });
  }
  const orphanFps = [...oldByFp.keys()].filter((fp) => !usedFps.has(fp));
  return {
    hasDeadKeys: byKey.has(DEAD_KEYS_KEY),
    oldCount: oldRecords.length,
    updates,
    skipped,
    orphanFps,
  };
}

const sqlStr = (s) => `'${String(s).replace(/'/g, "''")}'`;

/** D1: patch only `$.invalid_since` with json_set/json_patch so the rest of the
 *  (possibly >100KB) results JSON never has to travel through a SQL literal. */
export function sqlForUpdate(fp, map) {
  const k = sqlStr(`${RESULTS_PREFIX}${fp}`);
  const stmts = [
    `UPDATE store SET v = json_set(v, '$.invalid_since', json('{}')) WHERE k = ${k};`,
  ];
  const entries = Object.entries(map);
  for (let i = 0; i < entries.length; i += SQL_CHUNK_KEYS) {
    const chunk = Object.fromEntries(entries.slice(i, i + SQL_CHUNK_KEYS));
    stmts.push(
      `UPDATE store SET v = json_set(v, '$.invalid_since', ` +
        `json_patch(json_extract(v, '$.invalid_since'), json(${sqlStr(JSON.stringify(chunk))}))) ` +
        `WHERE k = ${k};`,
    );
  }
  return stmts;
}

// ── wrangler I/O ────────────────────────────────────────────────────────────

const WRANGLER = join(ROOT, "node_modules", "wrangler", "bin", "wrangler.js");

function wrangler(args) {
  const r = spawnSync(process.execPath, [WRANGLER, ...args], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
  });
  if (r.status !== 0) {
    throw new Error(`wrangler ${args.slice(0, 3).join(" ")} failed:\n${r.stderr || r.stdout}`);
  }
  return r.stdout;
}

function parseWranglerJson(out) {
  const start = out.search(/[\[{]/);
  if (start < 0) throw new Error(`no JSON in wrangler output:\n${out.slice(0, 500)}`);
  return JSON.parse(out.slice(start));
}

function makeBackend(opts) {
  const where = opts.local ? "--local" : "--remote";
  const tmp = mkdtempSync(join(tmpdir(), "dk-migrate-"));
  const cleanup = () => rmSync(tmp, { recursive: true, force: true });

  if (opts.d1) {
    // wrangler is spawned without a shell, so --command needs no quoting tricks.
    const runCommand = (sql) =>
      wrangler(["d1", "execute", opts.d1, where, "--json", "--yes", "--command", sql]);
    const runFile = (sql, name) => {
      const file = join(tmp, name);
      writeFileSync(file, sql);
      return wrangler(["d1", "execute", opts.d1, where, "--json", "--yes", `--file=${file}`]);
    };
    return {
      cleanup,
      read() {
        const out = runCommand(
          `SELECT k, v FROM store WHERE k = '${DEAD_KEYS_KEY}' OR k LIKE '${RESULTS_PREFIX}%';`,
        );
        const parsed = parseWranglerJson(out);
        return parsed.flatMap((s) => s.results || []);
      },
      write(updates) {
        const sql = updates.flatMap((u) => sqlForUpdate(u.fp, u.map)).join("\n");
        runFile(sql, "write.sql");
      },
      dropDeadKeys() {
        runCommand(`DELETE FROM store WHERE k = '${DEAD_KEYS_KEY}';`);
      },
    };
  }

  const kv = (args) => wrangler(["kv", "key", ...args, `--namespace-id=${opts.kv}`, where]);
  return {
    cleanup,
    read() {
      const names = parseWranglerJson(kv(["list"])).map((e) => e.name);
      const wanted = names.filter((n) => n === DEAD_KEYS_KEY || n.startsWith(RESULTS_PREFIX));
      return wanted.map((k) => ({ k, v: kv(["get", k, "--text"]) }));
    },
    write(updates) {
      for (const u of updates) {
        const file = join(tmp, `put-${u.fp}.json`);
        writeFileSync(file, JSON.stringify({ ...u.results, invalid_since: u.map }));
        kv(["put", `${RESULTS_PREFIX}${u.fp}`, `--path=${file}`]);
      }
    },
    dropDeadKeys() {
      kv(["delete", DEAD_KEYS_KEY]);
    },
  };
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function parseArgs(argv) {
  const o = { apply: false, drop: false, local: false, d1: "", kv: "" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") o.apply = true;
    else if (a === "--drop-dead-keys") o.drop = true;
    else if (a === "--local") o.local = true;
    else if (a === "--d1") o.d1 = argv[++i] || "";
    else if (a === "--kv") o.kv = argv[++i] || "";
    else if (a.startsWith("--d1=")) o.d1 = a.slice(5);
    else if (a.startsWith("--kv=")) o.kv = a.slice(5);
    else throw new Error(`unknown argument: ${a}`);
  }
  if (!!o.d1 === !!o.kv) throw new Error("specify exactly one of --d1 <DB名称> or --kv <KV_ID>");
  if (o.drop && !o.apply) throw new Error("--drop-dead-keys requires --apply");
  return o;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!existsSync(WRANGLER)) throw new Error("wrangler not found; run `npm install` first");
  const backend = makeBackend(opts);
  try {
    console.log(`Reading from ${opts.d1 ? `D1 ${opts.d1}` : `KV ${opts.kv}`} (${opts.local ? "local" : "remote"}) ...`);
    const rows = backend.read();
    const plan = buildPlan(rows);

    console.log(`\nold dead_keys records : ${plan.oldCount}${plan.hasDeadKeys ? "" : "  (key not found — nothing to carry over)"}`);
    console.log(`results to update     : ${plan.updates.length}`);
    for (const u of plan.updates) {
      console.log(
        `  ${u.fp.slice(0, 12)}…  keys=${Object.keys(u.map).length}  ` +
          `from-old=${u.fromOld}  kept-existing=${u.fromExisting}  defaulted-to-upload-day=${u.defaulted}`,
      );
    }
    for (const s of plan.skipped) console.log(`  skip ${s.fp.slice(0, 12)}…  ${s.reason}`);
    if (plan.orphanFps.length) {
      console.log(`old records whose card/results no longer exist (dropped): ${plan.orphanFps.length} fp(s)`);
    }

    if (!opts.apply) {
      console.log("\nDry run only. Re-run with --apply to write (a backup is written first).");
      return;
    }
    if (!plan.updates.length && !opts.drop) {
      console.log("\nNothing to write.");
      return;
    }

    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "-");
    const dir = join(ROOT, "backups");
    mkdirSync(dir, { recursive: true });
    const backupFile = join(dir, `dead-keys-since-backup-${stamp}.json`);
    const touched = new Set(plan.updates.map((u) => `${RESULTS_PREFIX}${u.fp}`));
    touched.add(DEAD_KEYS_KEY);
    writeFileSync(backupFile, JSON.stringify(rows.filter((r) => touched.has(r.k)), null, 1));
    console.log(`\nBackup written: ${backupFile}`);

    if (plan.updates.length) {
      backend.write(plan.updates);
      console.log(`Updated ${plan.updates.length} results:{fp} entries.`);
    }
    if (opts.drop) {
      backend.dropDeadKeys();
      console.log("Deleted old `dead_keys` key.");
    } else if (plan.hasDeadKeys) {
      console.log("Old `dead_keys` kept. After verifying the UI, re-run with --apply --drop-dead-keys to delete it.");
    }
  } finally {
    backend.cleanup();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (err) {
    console.error(`\nERROR: ${err.message}`);
    process.exit(1);
  }
}
