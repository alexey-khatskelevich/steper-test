import { balance } from "../database/store.js";
const newest = (db, table) =>
  db.prepare("SELECT * FROM " + table + " ORDER BY rowid DESC").all();
export function state(db) {
  return {
    balance: balance(db),
    people: db
      .prepare("SELECT name FROM accounts ORDER BY id")
      .all()
      .map((row) => row.name),
    date: db.prepare("SELECT business_day FROM metadata").get().business_day,
    orders: newest(db, "orders"),
    events: newest(db, "events"),
    ledger: newest(db, "ledger"),
    logs: newest(db, "logs"),
  };
}
export function history(db, { page = 1, kind = "all", q = "" }) {
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 1e6 ||
    !["all", "deposit", "transfer"].includes(kind) ||
    typeof q !== "string"
  )
    throw Error("Проверьте параметры истории");
  const filter = page === 1 ? kind : "all";
  const where =
    " WHERE (?='all' OR kind=?) AND instr(name || ' ' || id || ' ' || memo, ?) > 0";
  const args = [filter, filter, q];
  const total = db
    .prepare("SELECT count(*) AS n FROM orders" + where)
    .get(...args).n;
  const items = db
    .prepare(
      "SELECT * FROM orders" + where + " ORDER BY rowid DESC LIMIT 5 OFFSET ?",
    )
    .all(...args, 5 * (page - 1));
  return { kind: filter, total, items };
}

export function report(db, date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw Error("Требуется дата YYYY-MM-DD");
  const items = db
    .prepare(
      "SELECT * FROM orders WHERE kind='transfer' AND state='done' AND date(time)=? ORDER BY rowid DESC",
    )
    .all(date);
  return { items, cents: items.reduce((sum, o) => sum + o.cents, 0) };
}
