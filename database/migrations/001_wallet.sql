CREATE TABLE metadata (
    id INTEGER PRIMARY KEY CHECK(id = 1),
    sequence INTEGER NOT NULL,
    business_day TEXT NOT NULL
) STRICT;

CREATE TABLE accounts (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL
) STRICT;

CREATE TABLE orders (
    id TEXT PRIMARY KEY,
    time TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('deposit','transfer')),
    "to" INTEGER REFERENCES accounts(id),
    name TEXT NOT NULL,
    cents INTEGER NOT NULL CHECK(cents >= 0),
    key TEXT NOT NULL,
    memo TEXT NOT NULL,
    state TEXT NOT NULL CHECK(state IN ('pending','done','failed'))
) STRICT;
CREATE INDEX orders_key ON orders(key);
CREATE INDEX orders_time ON orders(time DESC);

CREATE TABLE events (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    attempt INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('ready','acked','rejected','unacked'))
) STRICT;

CREATE TABLE ledger (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    event_id TEXT NOT NULL REFERENCES events(id),
    time TEXT NOT NULL,
    delta INTEGER NOT NULL,
    balance INTEGER NOT NULL CHECK(balance >= 0)
) STRICT;
CREATE INDEX ledger_order ON ledger(order_id);

CREATE TABLE logs (
    time TEXT NOT NULL,
    trace TEXT NOT NULL,
    message TEXT NOT NULL
) STRICT;
CREATE INDEX logs_trace ON logs(trace);
