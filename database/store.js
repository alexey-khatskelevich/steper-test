import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const names = ["Алексей Орлов", "Мария Соколова", "Илья Волков", "Анна Белова"];

export function transaction(db, work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function reset(db) {
  transaction(db, () => {
    const date = new Date(Date.now() + 3 * 3600000 - 86400000)
      .toISOString()
      .slice(0, 10);
    const base = Date.parse(date + "T00:00:00+03:00");
    db.exec(
      "DELETE FROM logs; DELETE FROM ledger; DELETE FROM events; DELETE FROM orders; DELETE FROM accounts; DELETE FROM metadata;",
    );
    const insertAccount = db.prepare("INSERT INTO accounts VALUES (?,?)");
    names.forEach((name, i) => insertAccount.run(i, name));
    let sequence = 0;
    for (const table of ["orders", "events", "ledger", "logs"]) {
      const rows = JSON.parse(read(table + ".json"));
      const cols = Object.keys(rows[0]);
      const insert = db.prepare(
        "INSERT INTO " +
          table +
          " (" +
          cols.map((x) => '"' + x + '"').join(",") +
          ") VALUES (" +
          cols.map(() => "?").join(",") +
          ")",
      );
      for (const row of rows) {
        if (row.id) sequence = Math.max(sequence, Number(row.id.slice(1)));
        if ("time" in row) row.time = new Date(base + row.time).toISOString();
        insert.run(...cols.map((k) => row[k]));
      }
    }
    db.prepare("INSERT INTO metadata VALUES (1,?,?)").run(sequence, date);
  });
}

export function openStore(file = ":memory:") {
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;");
  if (db.prepare("PRAGMA user_version").get().user_version === 0) {
    transaction(db, () => {
      db.exec(read("migrations/001_wallet.sql"));
      db.exec("PRAGMA user_version=1");
    });
  }
  if (!db.prepare("SELECT 1 FROM metadata").get()) reset(db);
  return db;
}

export function nextId(db, prefix) {
  return (
    prefix +
    db
      .prepare(
        "UPDATE metadata SET sequence=sequence+1 WHERE id=1 RETURNING sequence",
      )
      .get().sequence
  );
}
export function balance(db) {
  return (
    db.prepare("SELECT balance FROM ledger ORDER BY rowid DESC LIMIT 1").get()
      ?.balance ?? 0
  );
}
export function record(db, id, message) {
  db.prepare("INSERT INTO logs VALUES (?,?,?)").run(
    new Date().toISOString(),
    id,
    message,
  );
}
