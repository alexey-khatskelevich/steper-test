import { balance, nextId, record, transaction } from "../database/store.js";
import { deliver } from "./worker.js";

export function submit(db, kind, input) {
  const recipient = kind === "transfer" ? input.to : null;
  const account = Number.isSafeInteger(recipient)
    ? db.prepare("SELECT name FROM accounts WHERE id=?").get(recipient)
    : null;
  if (kind === "transfer" && !account) return { error: "RECIPIENT" };
  const { key } = input;
  if (typeof key !== "string" || !key.trim() || key.length > 100)
    return { error: "KEY" };
  const memo = String(input.memo ?? "");
  if ([...memo].length > 200) return { error: "MEMO" };
  const amount = String(input.amount).replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(amount)) return { error: "AMOUNT" };
  const cents = Math.trunc(Number(amount) * 100);
  if (cents >= 1_000_000) return { error: "LIMIT" };
  if (kind === "transfer" && balance(db) < cents) return { error: "FUNDS" };

  const { id, eventId } = transaction(db, () => {
    const id = nextId(db, "T"),
      eventId = nextId(db, "E");
    db.prepare("INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,'pending')").run(
      id,
      new Date().toISOString(),
      kind,
      recipient,
      account?.name ?? "Пополнение",
      cents,
      key,
      memo,
    );
    db.prepare("INSERT INTO events VALUES (?,?,0,'ready')").run(eventId, id);
    record(db, id, "POST /" + kind + " key=" + key + " · publish " + eventId);
    return { id, eventId };
  });
  deliver(db, eventId);
  return db.prepare("SELECT * FROM orders WHERE id=?").get(id);
}
