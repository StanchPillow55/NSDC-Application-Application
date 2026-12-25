import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, test } from "node:test";
import worker from "../worker/index.js";

const schema = readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8");
let sqlite;
let env;
let nextIp = 1;

/** The part of the D1 interface that the Worker uses, on real SQLite. */
const d1 = (db) => ({
  prepare: (sql) => ({ bind: (...values) => ({ run: async () => db.prepare(sql).run(...values) }) }),
});

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(schema);
  env = { DB: d1(sqlite), ASSETS: { fetch: async () => new Response("<h1>page</h1>") } };
});

async function post(path, body, { ip = `10.0.0.${nextIp++}`, type = "application/json" } = {}) {
  const res = await worker.fetch(
    new Request(`https://site.test${path}`, {
      method: "POST",
      headers: { "content-type": type, "cf-connecting-ip": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    env,
  );
  return { status: res.status, json: await res.json(), headers: res.headers };
}
const rows = (table) => sqlite.prepare(`SELECT * FROM ${table}`).all();

test("newsletter saves an email once, whatever its case", async () => {
  assert.equal((await post("/api/newsletter", { email: " Sam@Example.com " })).status, 201);
  const again = await post("/api/newsletter", { email: "sam@example.com" });
  assert.deepEqual([again.status, again.json.ok], [200, true]);
  assert.deepEqual(rows("newsletter_subscribers").map((r) => r.email), ["sam@example.com"]);
});

test("join and contact save their fields", async () => {
  assert.equal((await post("/api/join", { name: "Sam  Lee", email: "s@e.co", major: "CS" })).status, 201);
  assert.equal((await post("/api/contact", { name: "Sam", email: "s@e.co", message: "Hi" })).status, 201);
  const [join] = rows("join_requests");
  assert.deepEqual([join.name, join.major, join.interest], ["Sam Lee", "CS", null]);
  assert.equal(rows("contact_messages")[0].message, "Hi");
});

test("the address is stored only as a hash", async () => {
  await post("/api/join", { name: "Sam", email: "s@e.co" }, { ip: "203.0.113.9" });
  const [row] = rows("join_requests");
  assert.match(row.ip_hash, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(row).includes("203.0.113.9"));
});

test("bad input is refused and nothing is saved", async () => {
  for (const [path, body, options] of [
    ["/api/newsletter", {}],
    ["/api/newsletter", { email: "nope" }],
    ["/api/join", { email: "s@e.co" }],
    ["/api/contact", { name: "Sam", email: "s@e.co" }],
    ["/api/join", "{"],
    ["/api/join", "null"],
    ["/api/join", { name: "x".repeat(9000), email: "s@e.co" }],
    ["/api/join", { name: "Sam", email: "s@e.co" }, { type: "text/plain" }],
  ]) {
    assert.equal((await post(path, body, options)).status, 400);
  }
  for (const table of ["newsletter_subscribers", "join_requests", "contact_messages"]) assert.equal(rows(table).length, 0);
});

test("SQL in a field is stored as text", async () => {
  await post("/api/join", { name: "'); DROP TABLE join_requests;--", email: "s@e.co" });
  assert.equal(rows("join_requests").length, 1);
});

test("the ninth post in a minute from one address is refused", async () => {
  const from = { ip: "198.51.100.1" };
  for (let i = 0; i < 8; i++) assert.equal((await post("/api/newsletter", { email: `a${i}@e.co` }, from)).status, 201);
  assert.equal((await post("/api/newsletter", { email: "z@e.co" }, from)).status, 429);
  assert.equal((await post("/api/newsletter", { email: "z@e.co" })).status, 201);
});

test("visitors cannot read submissions", async () => {
  for (const method of ["GET", "PUT", "DELETE"]) {
    assert.equal((await worker.fetch(new Request("https://site.test/api/join", { method }), env)).status, 405);
  }
  assert.equal((await post("/api/other", {})).status, 404);
});

test("a missing or failing database gives a plain error", async (t) => {
  t.mock.method(console, "error", () => {});
  sqlite.exec("DROP TABLE join_requests");
  const failed = await post("/api/join", { name: "Sam", email: "s@e.co" });
  assert.deepEqual([failed.status, failed.json.error], [500, "Could not save your request. Try again."]);
  env.DB = undefined;
  assert.equal((await post("/api/join", { name: "Sam", email: "s@e.co" })).status, 503);
});

test("pages and API answers carry the security headers", async () => {
  const page = await worker.fetch(new Request("https://site.test/"), env);
  for (const headers of [page.headers, (await post("/api/newsletter", {})).headers]) {
    assert.match(headers.get("strict-transport-security"), /max-age=31536000/);
    assert.match(headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.equal(headers.get("x-frame-options"), "DENY");
    assert.equal(headers.get("x-content-type-options"), "nosniff");
  }
});
