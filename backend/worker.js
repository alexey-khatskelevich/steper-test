import { balance, nextId, record, transaction } from "../database/store.js";

export function deliver(db, eventId) {
  const load = db.prepare("SELECT * FROM events WHERE id=?");
  const event = typeof eventId === "string" && load.get(eventId);
  if (!event || event.status === "rejected") return { error: "UNAVAILABLE" };
  const order = db
    .prepare("SELECT * FROM orders WHERE id=?")
    .get(event.order_id);
  const log = (msg) => record(db, order.id, msg);
  const status = db.prepare("UPDATE events SET status=? WHERE id=?");
  const accepted = transaction(db, () => {
    db.prepare(
      "UPDATE events SET status='unacked', attempt=attempt+1 WHERE id=?",
    ).run(eventId);
    log("worker received " + eventId + " attempt=" + (event.attempt + 1));
    if (order.kind === "deposit" && order.state === "done") return true;
    const delta =
      order.kind === "deposit"
        ? order.cents
        : order.to === 0
          ? 0
          : -order.cents;
    const remaining = balance(db) + delta;
    if (remaining < 0) {
      if (order.state === "pending")
        db.prepare("UPDATE orders SET state='failed' WHERE id=?").run(order.id);
      status.run("rejected", eventId);
      log("insufficient funds");
      return false;
    }
    const id = nextId(db, "L");
    db.prepare("INSERT INTO ledger VALUES (?,?,?,?,?,?)").run(
      id,
      order.id,
      eventId,
      new Date().toISOString(),
      delta,
      remaining,
    );
    db.prepare("UPDATE orders SET state='done' WHERE id=?").run(order.id);
    log("db COMMIT " + id + " delta=" + delta);
    return true;
  });
  if (accepted)
    transaction(db, () => {
      status.run("acked", eventId);
      log("worker ACK " + eventId);
    });
  return load.get(eventId);
}

export function resume(db) {
  const backlog = db
    .prepare(
      "SELECT id FROM events WHERE status IN ('ready','unacked') ORDER BY rowid",
    )
    .all();
  for (const event of backlog) deliver(db, event.id);
}
