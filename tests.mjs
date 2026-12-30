import test from "node:test";
import assert from "node:assert/strict";
import { clean, compile, segments, ident } from "./engine.mjs";
import init from "sql.js";
const SQL = await init();
const d = clean([
  ["Region", "Revenue"],
  [" North", "100"],
  ["North", "100"],
  ["North", "250"],
  ["South", null],
  [],
]);
const db = new SQL.Database();
db.run("CREATE TABLE data (Region, Revenue)");
for (const row of d.rows) db.run("INSERT INTO data VALUES (?,?)", row);
const run = (q) => db.exec(compile(q, d))[0].values;
test("trim, deduplicate, keep NULL", () =>
  assert.deepEqual([d.duplicates, d.empty, d.missing], [1, 1, 1]));
test("average ignores NULL", () =>
  assert.equal(run("Average Revenue")[0][0], 175));
test("Hindi and English", () =>
  assert.deepEqual(run("क्षेत्र के अनुसार कुल बिक्री"), run("Revenue by Region")));
test("group totals", () =>
  assert.deepEqual(run("Revenue by Region"), [
    ["North", 350],
    ["South", null],
  ]));
test("row count", () => assert.equal(run("Count rows")[0][0], 3));
test("reject filters", () => assert.throws(() => run("Revenue in North")));
test("quote identifiers", () => assert.equal(ident('a"b'), '"a""b"'));
test("reject duplicate headers", () =>
  assert.throws(() =>
    clean([
      ["a", "A"],
      [1, 2],
    ]),
  ));
test("deterministic groups", () =>
  assert.match(segments([1, 3, 11, 13]), /12 vs 2/));
test("constant data", () => assert.equal(segments([0, 0]), ""));
