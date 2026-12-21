import test from "node:test";
import assert from "node:assert/strict";
import { setup } from "./http.js";

test("Главная страница подключает клиент кошелька", async (t) => {
  const request = setup(t);
  const { status, data } = await request("/");
  assert.equal(status, 200);
  assert.match(data, /script src="\/app.js"/);
});

test("Успешное пополнение увеличивает остаток", async (t) => {
  const request = setup(t);
  const before = await request("/api/state");
  const res = await request("/api/deposit", {
    key: "top-up",
    amount: "125.50",
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.state, "done");
  const after = await request("/api/state");
  assert.equal(after.data.balance, before.data.balance + 12550);
});

test("Перевод отображается первым в истории", async (t) => {
  const request = setup(t);
  const { data: order } = await request("/api/transfer", {
    key: "lunch",
    to: 2,
    amount: 320,
    memo: "Обед",
  });
  assert.equal(order.state, "done");
  const { data } = await request("/api/history", { page: 1 });
  assert.equal(data.items[0].id, order.id);
  assert.equal(data.items[0].cents, 32000);
  assert.equal(data.items[0].memo, "Обед");
});

test("Несуществующий получатель не меняет остаток", async (t) => {
  const request = setup(t);
  const { data: before } = await request("/api/state");
  const { data } = await request("/api/transfer", {
    to: 555,
    key: "coffee",
    amount: 150,
  });
  assert.equal(data.error, "RECIPIENT");
  const { data: after } = await request("/api/state");
  assert.equal(after.balance, before.balance);
});
