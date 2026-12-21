import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openStore, reset } from "../database/store.js";
import { submit } from "./payments.js";
import { deliver, resume } from "./worker.js";
import { query } from "./query.js";
import { state, history, report } from "./read.js";

const assets = new Map([
  ["/", ["index.html", "text/html"]],
  ["/app.js", ["app.js", "text/javascript"]],
  ["/style.css", ["style.css", "text/css"]],
]);
const actions = {
  transfer: (db, b) => submit(db, "transfer", b),
  deposit: (db, b) => submit(db, "deposit", b),
  replay: (db, b) => deliver(db, b.id),
  history,
  report: (db, b) => report(db, b.date),
  query: (db, b) => query(db, b.sql),
  reset: (db) => {
    reset(db);
    return { ok: true };
  },
};
export function application(db) {
  resume(db);
  return createServer(async (req, res) => {
    function send(status, data, mime = "application/json") {
      res.writeHead(status, {
        "Content-Type": mime + "; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      });
      res.end(mime === "application/json" ? JSON.stringify(data) : data);
    }
    try {
      const url = req.url.split("?")[0];
      if (req.method === "GET" && assets.has(url)) {
        const [file, mime] = assets.get(url);
        return send(
          200,
          readFileSync(new URL("../frontend/" + file, import.meta.url)),
          mime,
        );
      }
      if (req.method === "GET" && url === "/api/state")
        return send(200, state(db));
      const path = url.slice(5);
      if (!url.startsWith("/api/") || !Object.hasOwn(actions, path))
        return send(404, { error: "NOT_FOUND" });
      if (req.method !== "POST") return send(405, { error: "METHOD" });
      if (req.headers["sec-fetch-site"] === "cross-site")
        return send(403, { error: "ORIGIN" });
      if (
        req.headers["content-type"]?.split(";")[0].trim() !== "application/json"
      )
        return send(415, { error: "CONTENT_TYPE" });
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 16000) return send(413, { error: "BODY_SIZE" });
      }
      const body = JSON.parse(raw || "{}");
      if (!body || typeof body !== "object" || Array.isArray(body))
        return send(400, { error: "BODY" });
      return send(200, actions[path](db, body));
    } catch (e) {
      if (e instanceof SyntaxError) return send(400, { error: "JSON" });
      if (e.code) {
        console.error(e);
        return send(500, { error: "INTERNAL" });
      }
      send(400, { error: e.message });
    }
  });
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const port = Number(process.env.PORT || 4173);
  const db = openStore(
    process.env.DB_FILE ||
      fileURLToPath(new URL("../database/wallet.sqlite", import.meta.url)),
  );
  const server = application(db);
  server.listen(port, process.env.BIND || "127.0.0.1", () =>
    console.log("Кошелёк · http://127.0.0.1:" + server.address().port),
  );
}
