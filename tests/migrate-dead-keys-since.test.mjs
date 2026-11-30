import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  buildInvalidSince,
  buildPlan,
  sqlForUpdate,
} from "../scripts/migrate-dead-keys-since.mjs";

const D1 = "2026-11-01T00:00:00.000Z";
const D2 = "2026-11-10T00:00:00.000Z";

function results(over = {}) {
  return {
    provider_type: "openai",
    api_base: "https://x.test/v1",
    uploaded_at: "2026-11-30T08:00:00.000Z",
    valid_keys: ["sk-ok"],
    invalid_groups: [
      { error_code: 401, error_reason: "bad", error_detail: null, api_keys: ["sk-a", "sk-b"] },
      { error_code: 429, error_reason: "slow", error_detail: null, api_keys: ["sk-c"] },
    ],
    proven_working_models: ["m1"],
    failed_models: [],
    ...over,
  };
}

test("buildInvalidSince takes old dates, ignores recovered keys, defaults unknown keys to the upload day", () => {
  const old = [
    { fp: "f1", api_key: "sk-a", expired_at: D1 },
    { fp: "f1", api_key: "sk-b", expired_at: D2, created_at: "2026-11-12T10:00:00.000Z" },
    { fp: "f1", api_key: "sk-recovered", expired_at: D1 },
  ];
  const out = buildInvalidSince(results(), old);
  assert.deepEqual(out.map, {
    "sk-a": D1,
    "sk-b": D2,
    "sk-c": "2026-11-30T00:00:00.000Z",
  });
  assert.equal(out.fromOld, 2);
  assert.equal(out.defaulted, 1);
  assert.ok(!("sk-recovered" in out.map));
});

test("buildInvalidSince keeps the earliest of old date and existing invalid_since (idempotent, safe after deploy)", () => {
  const r = results({ invalid_since: { "sk-a": "2026-11-20T00:00:00.000Z", "sk-b": "2026-10-01T00:00:00.000Z" } });
  const old = [
    { fp: "f1", api_key: "sk-a", expired_at: D1 },
    { fp: "f1", api_key: "sk-b", expired_at: D2 },
  ];
  const first = buildInvalidSince(r, old);
  assert.equal(first.map["sk-a"], D1); // old is earlier
  assert.equal(first.map["sk-b"], "2026-10-01T00:00:00.000Z"); // existing is earlier
  assert.equal(first.map["sk-c"], "2026-11-30T00:00:00.000Z");
  const again = buildInvalidSince({ ...r, invalid_since: first.map }, old);
  assert.deepEqual(again.map, first.map);
});

test("buildPlan groups old records by fp, skips up-to-date and unparseable results, reports orphans", () => {
  const rows = [
    {
      k: "dead_keys",
      v: JSON.stringify([
        { fp: "f1", api_key: "sk-a", expired_at: D1 },
        { fp: "gone", api_key: "sk-z", expired_at: D1 },
      ]),
    },
    { k: "results:f1", v: JSON.stringify(results()) },
    { k: "results:f2", v: "not json" },
    {
      k: "results:f3",
      v: JSON.stringify(
        results({
          invalid_groups: [],
          invalid_since: {},
        }),
      ),
    },
  ];
  const plan = buildPlan(rows);
  assert.equal(plan.oldCount, 2);
  assert.equal(plan.updates.length, 1);
  assert.equal(plan.updates[0].fp, "f1");
  assert.equal(plan.updates[0].map["sk-a"], D1);
  assert.deepEqual(plan.skipped.map((s) => s.fp).sort(), ["f2", "f3"]);
  assert.deepEqual(plan.orphanFps, ["gone"]);
});

test("buildPlan works when dead_keys does not exist (already deleted)", () => {
  const plan = buildPlan([{ k: "results:f1", v: JSON.stringify(results()) }]);
  assert.equal(plan.hasDeadKeys, false);
  assert.equal(plan.updates.length, 1);
  assert.equal(plan.updates[0].defaulted, 3);
});

test("generated SQL patches only invalid_since in real SQLite, across chunks and with quotes in keys", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE store (k TEXT PRIMARY KEY, v TEXT NOT NULL)");

  const keys = Array.from({ length: 1000 }, (_, i) => `sk-${i}`);
  keys.push("sk-it's \"quoted\"");
  const big = results({
    invalid_groups: [{ error_code: 401, error_reason: "bad", error_detail: { message: "x".repeat(50) }, api_keys: keys }],
    model_performance: { m1: { sample: "y".repeat(200_000) } }, // far beyond one SQL statement budget
  });
  db.prepare("INSERT INTO store (k, v) VALUES (?, ?)").run("results:f1", JSON.stringify(big));
  db.prepare("INSERT INTO store (k, v) VALUES (?, ?)").run("results:other", JSON.stringify(results()));

  const old = keys.slice(0, 700).map((k, i) => ({ fp: "f1", api_key: k, expired_at: i % 2 ? D1 : D2 }));
  const built = buildInvalidSince(big, old);
  const stmts = sqlForUpdate("f1", built.map);
  assert.ok(stmts.length >= 4, "1001 keys should be split into several statements");
  assert.ok(stmts.every((s) => s.length < 90_000), "every statement stays small");
  db.exec(stmts.join("\n"));

  const after = JSON.parse(db.prepare("SELECT v FROM store WHERE k = 'results:f1'").get().v);
  assert.deepEqual(after.invalid_since, built.map);
  assert.equal(Object.keys(after.invalid_since).length, 1001);
  assert.equal(after.invalid_since["sk-it's \"quoted\""], "2026-11-30T00:00:00.000Z");
  assert.equal(after.invalid_since["sk-0"], D2);
  assert.equal(after.invalid_since["sk-1"], D1);
  // everything else is untouched
  const { invalid_since, ...rest } = after;
  assert.deepEqual(rest, big);
  // other rows are untouched
  const other = JSON.parse(db.prepare("SELECT v FROM store WHERE k = 'results:other'").get().v);
  assert.equal("invalid_since" in other, false);

  // re-running the same SQL is idempotent
  db.exec(stmts.join("\n"));
  const again = JSON.parse(db.prepare("SELECT v FROM store WHERE k = 'results:f1'").get().v);
  assert.deepEqual(again.invalid_since, built.map);
});

test("CLI refuses ambiguous or unsafe arguments before touching anything", async () => {
  const { spawnSync } = await import("node:child_process");
  const run = (...args) =>
    spawnSync(process.execPath, ["scripts/migrate-dead-keys-since.mjs", ...args], { encoding: "utf8" });
  assert.notEqual(run().status, 0);
  assert.notEqual(run("--d1", "a", "--kv", "b").status, 0);
  const drop = run("--d1", "a", "--drop-dead-keys");
  assert.notEqual(drop.status, 0);
  assert.match(drop.stderr, /requires --apply/);
});
