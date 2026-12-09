import { afterAll, describe, expect, it } from "vitest";
import { runMigrations } from "../apps/server/src/migrations.js";
import { MySqlRepository } from "../apps/server/src/mysql-repository.js";
import { MemoryRepository, type Repository } from "../apps/server/src/repository.js";
import type { IncidentRow } from "../packages/contracts/src/index.js";

// Same contract for both stores. MySQL runs only against a throwaway local database:
// TEST_MYSQL_URL=mysql://root:x@127.0.0.1:33999/ops_test (the name must end in _test).
const url = process.env.TEST_MYSQL_URL;
if (url && !/^mysql:\/\/[^@/]*@127\.0\.0\.1:\d+\/\w+_test$/.test(url)) throw new Error("TEST_MYSQL_URL must be a local *_test database");
const target = url ? new URL(url) : null;
const db = target && { host: target.hostname, port: Number(target.port), user: target.username, password: target.password, database: target.pathname.slice(1) };
const mysql = db ? new MySqlRepository(db) : null;
const pool = mysql?.pool;
afterAll(() => mysql?.close());

const id = (n: number) => String(n).padStart(32, "0");
const row = (n: number, patch: Partial<IncidentRow> = {}): IncidentRow => ({
  id: id(n), key: `k${n}`, kind: "condition", severity: "warning", title: "WhatsApp sin vista previa 🔔", detail: "ñandú", status: "open", count: 1,
  firstAt: new Date(Date.now() - 60_000).toISOString(), lastAt: new Date(Date.now() - n).toISOString(), resolvedAt: null, ...patch,
} as IncidentRow);

const stores: Array<[string, () => Promise<Repository>]> = [["memory", async () => new MemoryRepository()]];
if (pool && mysql) stores.push(["mysql", async () => {
  await runMigrations(pool);
  await runMigrations(pool); // a second start changes nothing
  await pool.query("DELETE FROM notifications");
  return mysql;
}]);

describe.each(stores)("notifications in %s", (_name, open) => {
  it("updates, reads per user, escalates, resolves and expires", async () => {
    const store = await open();
    const old = new Date(Date.now() - 400 * 86_400_000).toISOString();
    await store.upsertNotifications([row(1), row(2, { severity: "info" }), row(3, { status: "resolved", resolvedAt: old })]);
    await store.upsertNotifications([row(1, { count: 5 })]);
    expect(await store.countUnreadNotifications("u1")).toBe(1);
    const listed = await store.listNotifications("u1", 50);
    expect(listed.map((r) => r.id).sort()).toEqual([id(1), id(2)]);
    expect(listed.find((r) => r.id === id(1))).toMatchObject({ count: 5, title: "WhatsApp sin vista previa 🔔", detail: "ñandú", read: false });

    await store.markNotificationsRead("u1", [id(1), id(99)]);
    await store.markNotificationsRead("u1", [id(1)]);
    expect([await store.countUnreadNotifications("u1"), await store.countUnreadNotifications("u2")]).toEqual([0, 1]);
    await store.upsertNotifications([row(1, { severity: "critical" })]); // got worse: unread again
    expect(await store.countUnreadNotifications("u1")).toBe(1);

    const resolvedAt = new Date().toISOString();
    await store.upsertNotifications([row(1, { status: "resolved", resolvedAt })]);
    expect((await store.listNotifications("u1", 50)).find((r) => r.id === id(1))).toMatchObject({ status: "resolved", resolvedAt });
  });

  it("accepts the same batch twice at once", async () => {
    const store = await open();
    const batch = Array.from({ length: 50 }, (_, n) => row(n + 10));
    await Promise.all([store.upsertNotifications(batch), store.upsertNotifications(batch)]);
    expect(await store.listNotifications("u1", 100)).toHaveLength(50);
  });
});
