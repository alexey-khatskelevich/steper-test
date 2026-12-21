const $ = (id) => document.getElementById(id),
  modal = $("modal"),
  main = $("main");
const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icons = [
  "M3 7h18v13H3z M3 7l14-4v4 M21 12h-6v4h6",
  "M3 12a9 9 0 1 0 3-7L3 8M3 3v5h5m4-1v6l3 2",
  "M4 20V10m8 10V4m8 16v-7",
  "M8 5l-7 7 7 7m8-14 7 7-7 7M14 3l-4 18",
  "M5 19 19 5M6 5h13v13",
  "M19 5 5 19M5 6v13h13",
  "M12 5v14M5 12h14",
  "M3 4h7l2 2h9v14H3z",
];
const ic = (n) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[n] +
  '"/></svg>';
const money = (n) =>
  (n / 100).toLocaleString("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + " ₽";
const when = (t) =>
  new Date(t).toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  });
const key = () => Date.now() + "-" + Math.random().toString(36).slice(2, 8);
let s,
  tab = 0,
  tool = 0,
  kind = "all",
  page = 1,
  q = "",
  date = "",
  timer,
  revision = 0;
function defaultRequest() {
  return {
    path: "transfer",
    body: { to: 1, amount: "500.00", key: key(), memo: "Такси" },
  };
}
let last = defaultRequest();
function toast(t) {
  $("toast").textContent = t;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").textContent = ""), 3500);
}
async function call(path, b) {
  const res = await fetch(
    "api/" + path,
    b
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(b),
        }
      : {},
  );
  const r = await res.json();
  if (!res.ok) throw Error(r.error);
  return r;
}
window.onunhandledrejection = (e) => toast(e.reason.message);
function table(rows) {
  if (!rows.length) return '<p class="empty">Нет записей</p>';
  return (
    '<div class="scroll"><table><thead><tr>' +
    Object.keys(rows[0])
      .map((k) => "<th>" + esc(k) + "</th>")
      .join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (r) =>
          "<tr>" +
          Object.values(r)
            .map((x) => "<td>" + esc(x) + "</td>")
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function popup(t, body) {
  modal.innerHTML =
    '<div class="between title"><h2>' +
    t +
    '</h2><button onclick="modal.close()" aria-label="Закрыть">×</button></div>' +
    body;
  modal.showModal();
}
async function repeatTransfer(id) {
  const order = s.orders.find((item) => item.id === id);
  if (!order || order.kind !== "transfer" || order.state !== "done") {
    toast("Перевод недоступен");
    return;
  }
  await go(0);
  const form = $("transfer-form");
  if (!form) return;
  form.elements.to.value = String(order.to);
  form.elements.amount.value = (order.cents / 100).toFixed(2);
  form.elements.memo.value = order.memo;
  form.elements.amount.focus();
}
function rows(items, withActions = false) {
  return (
    items
      .map((o) => {
        const plus = o.kind === "deposit",
          color = plus ? "green" : "";
        const action =
          withActions && !plus && o.state === "done"
            ? `<button class="link" onclick="repeatTransfer('${o.id}')">Повторить</button>`
            : "";
        return `<div class="item between"><div class="row"><div class="icon ${color}">${ic(plus ? 5 : 4)}</div><div><b>${esc(o.name)}</b><small>${when(o.time)} · ${o.id}</small>${action}</div></div><div class="money"><b class="${color}">${plus ? "+" : "−"} ${money(o.cents)}</b><small>${{ done: "Выполнено", failed: "Отклонено", pending: "В обработке" }[o.state]}</small></div></div>`;
      })
      .join("") || '<div class="empty">Нет операций</div>'
  );
}
function rules() {
  popup(
    "Требования",
    `<p>Алексей Орлов · счёт 0. Все средства учебные. Время интерфейса и отчётов — Москва (UTC+3). В журналах время указано в UTC.</p><ol>
<li>Можно пополнять счёт и переводить другим пользователям от 0,01 до 10 000 ₽ включительно. До двух знаков после запятой, без комиссии и округления. Овердрафт запрещён.</li>
<li>Нельзя переводить себе. Сообщение до 80 символов. При нарушении правил операция отклоняется без проводок.</li>
<li>Один ключ запроса соответствует одной операции. Повтор с тем же телом возвращает прежний результат. Изменённое тело с тем же ключом вызывает конфликт. Разные ключи допускают равные суммы.</li>
<li>При повторной доставке одного события баланс изменяется только один раз. Подтверждение приходит после записи. Отложенная операция может ждать запуска обработчика.</li>
<li>История содержит пять операций на странице. Поиск по имени, номеру и комментарию игнорирует регистр. При переходе между страницами фильтры сохраняются.</li>
<li>Расходы включают выполненные исходящие переводы за выбранный календарный день по Москве. Один перевод учитывается один раз.</li></ol><p>В разделе «Инструменты» доступны журнал, данные и повторы запросов. Все изменения ограничены этим стендом.</p>`,
  );
}
const amountField =
  '<label>Сумма, ₽<input name="amount" required inputmode="decimal" placeholder="0,00" autocomplete="off"></label>';
function deposit() {
  popup(
    "Пополнить счёт",
    '<form class="stack" onsubmit="pay(event,true)">' +
      amountField +
      '<button class="primary">Пополнить</button></form>',
  );
}
function ticket() {
  popup(
    "Обращение № 1042",
    `<p class="tip">«В 14:30 я перевёл Марии 500 ₽ за такси. В истории один перевод, а с баланса ушла тысяча. Почему?»</p><p class="sp">Дата операции — ${s.date} по Москве. Проверьте сумму, восстановите события и предложите проверку исправления. Обоснуйте выводы данными стенда.</p>`,
  );
}
async function pay(ev, plus = false) {
  ev.preventDefault();
  let form = ev.target,
    btn = form.querySelector("button.primary");
  btn.disabled = true;
  try {
    const b = Object.fromEntries(new FormData(form));
    if (!plus) b.to = Number(b.to);
    b.key = key();
    last = { path: plus ? "deposit" : "transfer", body: b };
    const r = await call(last.path, b);
    if (r.error) {
      toast(
        {
          FUNDS: "Недостаточно средств",
          LIMIT: "Превышен лимит",
          SELF: "Выберите другой счёт",
          MEMO: "Слишком длинное сообщение",
          AMOUNT: "Проверьте сумму",
        }[r.error] || r.error,
      );
      if (plus) modal.close();
      return;
    }
    modal.close();
    await go(0);
    toast(
      (r.state === "pending" ? "В обработке · " : "Операция выполнена · ") +
        r.id,
    );
  } finally {
    btn.disabled = false;
  }
}
function home() {
  return `<div class="grid"><div class="stack"><div class="hero"><div>Доступный баланс</div><div class="amount">${money(s.balance)}</div><div class="between"><small>Алексей Орлов　 •••• 4082</small><button onclick="deposit()">${ic(6)} Пополнить</button></div></div>
<div class="card"><div class="between"><h2>Последние операции</h2><button class="link" onclick="go(1)">Все операции →</button></div>${rows(s.orders.slice(0, 4))}</div></div>
<div class="stack"><form id="transfer-form" class="card stack" onsubmit="pay(event)"><h2>Новый перевод</h2><label>Получатель<select name="to">${[1, 2, 3, 0].map((i) => '<option value="' + i + '">' + s.people[i] + (i === 0 ? " (вы)" : "") + "</option>").join("")}</select></label>${amountField}<div class="row">${[500, 1000, 2500].map((n) => '<button class="chip" type="button" onclick="this.form.amount.value=' + n + '">' + money(n).replace(",00", "") + "</button>").join("")}</div>
<label>Сообщение<input name="memo" placeholder="Необязательно"></label><div class="between"><small>Комиссия</small><b>0 ₽</b></div><button class="primary">Перевести ${ic(4)}</button></form>
<button onclick="ticket()" class="card between"><span class="row">${ic(7)} Обращение № 1042</span><span class="tag">Открыть →</span></button></div></div>`;
}
async function historyView() {
  const r = await call("history", { kind, page, q });
  kind = r.kind;
  return `<div class="card"><form class="row wrap" onsubmit="event.preventDefault();q=this.search.value;kind=this.typeFilter.value;page=1;go(1)"><input name="search" placeholder="Имя, номер или сообщение" value="${esc(q)}"><select name="typeFilter" class="compact" onchange="this.form.requestSubmit()">${[
    "Все типы",
    "Переводы",
    "Пополнения",
  ]
    .map((l, i) => {
      let v = ["all", "transfer", "deposit"][i];
      return (
        '<option value="' +
        v +
        '" ' +
        (kind === v ? "selected" : "") +
        ">" +
        l +
        "</option>"
      );
    })
    .join(
      "",
    )}</select><button class="primary">Найти</button></form>${rows(r.items, true)}
 <div class="between sp"><button ${page <= 1 ? "disabled" : ""} onclick="page--;go(1)">← Назад</button><small>${page} из ${Math.max(1, Math.ceil(r.total / 5))}</small><button ${page * 5 >= r.total ? "disabled" : ""} onclick="page++;go(1)">Далее →</button></div></div>`;
}
async function report() {
  date ||= s.date;
  let r = await call("report", { date });
  return `<div class="card"><div class="between wrap"><h2>Расходы за день</h2><label class="compact">Дата по Москве<input type="date" value="${date}" onchange="date=this.value;go(2)"></label></div><div class="amount">${money(r.cents)}</div>${rows(r.items)}</div>`;
}
let sql = "SELECT * FROM ledger LIMIT 20",
  logQ = "";
function toolsView() {
  let parts = [
    `<p>GET state · POST transfer, deposit, replay, query, history, report</p><small>${"Базовый адрес " + esc(new URL("api/", location.href).href)} · JSON · суммы запроса в рублях, ответа в копейках. HTTP 200 может содержать error.</small><p>Получатели — ${s.people.map((p, i) => i + " — " + p).join(", ")}.</p>
 <select id="path" onchange="example(this.value)">${["transfer", "deposit", "state", "replay", "query", "history", "report"].map((p) => "<option " + (p === last.path ? "selected" : "") + ">" + p + "</option>").join("")}</select><textarea id="body" rows="7">${esc(JSON.stringify(last.body, null, 2))}</textarea><div class="row wrap"><button class="primary" onclick="send()">Отправить</button><button onclick="example($('path').value)">Новый пример</button></div><pre id="result">Здесь появится ответ</pre>`,
    `<div class="row wrap">${["ledger", "orders", "events", "logs"].map((t) => "<button onclick=\"selectTable('" + t + "')\">" + t + "</button>").join("")}</div><small>Только чтение · SELECT поля FROM таблица [WHERE поле = 'значение'] [LIMIT n] · до 100 строк. Пример — SELECT * FROM ledger WHERE order_id = 'T4101'</small><textarea rows="3" id="sql">${esc(sql)}</textarea><button class="primary" onclick="runQuery()">Выполнить</button><div id="result"></div>`,
    `<input id="logq" placeholder="Поиск по trace, событию или тексту" oninput="logQ=this.value;logs()" value="${esc(logQ)}"><div id="logrows"></div>`,
    `<p>Обработчик ${s.paused ? "остановлен" : "работает"}. Можно повторно доставить событие на стенде.</p><div class="row wrap"><select id="eventid">${s.events.map((e) => '<option value="' + e.id + '">' + e.id + " · " + e.order_id + "</option>").join("")}</select><button class="primary" onclick="replay()">Повторить доставку</button></div>${table(s.events)}`,
  ];
  return (
    '<div class="card stack"><div class="tabs">' +
    ["API", "SQL", "Логи", "Очередь"]
      .map(
        (t, i) =>
          '<button class="' +
          (i === tool ? "active" : "") +
          '" onclick="tool=' +
          i +
          ';go(3)">' +
          t +
          "</button>",
      )
      .join("") +
    "</div>" +
    parts[tool] +
    "</div>"
  );
}
function example(p) {
  $("body").value = JSON.stringify(
    {
      transfer: { to: 1, amount: "500.00", key: key(), memo: "Такси" },
      deposit: { amount: "1000", key: key() },
      replay: { id: s.events[0].id },
      query: { sql },
      history: { page: 1, kind: "all", q: "" },
      report: { date: s.date },
      state: {},
    }[p],
    null,
    2,
  );
}
async function send() {
  try {
    const p = $("path").value,
      b = JSON.parse($("body").value);
    last = { path: p, body: b };
    const r = await call(p, p === "state" ? undefined : b);
    $("result").textContent = JSON.stringify(r, null, 2);
  } catch (e) {
    toast(e.message);
  }
}
function logs() {
  $("logrows").innerHTML = table(
    s.logs.filter((r) =>
      Object.values(r).join(" ").toLowerCase().includes(logQ.toLowerCase()),
    ),
  );
}
function selectTable(t) {
  $("sql").value = "SELECT * FROM " + t + " LIMIT 20";
  runQuery();
}
async function runQuery() {
  sql = $("sql").value;
  try {
    $("result").innerHTML = table(await call("query", { sql }));
  } catch (e) {
    $("result").textContent = e.message;
  }
}
async function replay() {
  let r = await call("replay", { id: $("eventid").value });
  toast(r.error || "Доставка · " + r.id);
  await go(3);
}
async function resetWallet() {
  if (
    !confirm("Сбросить операции в локальной базе и загрузить исходные данные?")
  )
    return;
  await call("reset", {});
  page = 1;
  kind = "all";
  q = date = logQ = "";
  last = defaultRequest();
  await go(0);
}
async function go(i) {
  const rev = ++revision;
  tab = i;
  s = await call("state");
  const labels = ["Кошелёк", "История", "Аналитика", "Инструменты"];
  const content = await [home, historyView, report, toolsView][i]();
  if (rev !== revision) return;
  $("nav").innerHTML = labels
    .map(
      (l, j) =>
        '<button class="' +
        (i === j ? "active" : "") +
        '" onclick="go(' +
        j +
        ')">' +
        ic(j) +
        l +
        "</button>",
    )
    .join("");
  main.innerHTML =
    '<div class="between title"><h1>' +
    ["Мой кошелёк", "История операций", "Аналитика", "Инструменты"][i] +
    '</h1><div class="row"><button class="link" onclick="rules()">Требования</button><button class="chip" title="Обновить" onclick="go(tab)">↻</button></div></div>' +
    content +
    '<div class="between sp"><small>Локальный стенд · SQLite</small><button class="link" onclick="resetWallet()">Сбросить стенд</button></div>';
  if (i === 3 && tool === 1) await runQuery();
  if (i === 3 && tool === 2) logs();
}
go(0);
