import { duplexPair } from "node:stream";
import { application } from "../backend/server.js";
import { openStore } from "../database/store.js";

// Drive the Node HTTP parser in memory. Each test owns a fresh SQLite database.
export function setup(t) {
  const db = openStore();
  const server = application(db);
  t.after(() => db.close());
  return async (path, body) => {
    const [client, socket] = duplexPair();
    server.emit("connection", socket);
    const payload = body === undefined ? "" : JSON.stringify(body);
    const method = body === undefined ? "GET" : "POST";
    const headers = [
      method + " " + path + " HTTP/1.0",
      "Host: localhost",
      "Connection: close",
      "Content-Type: application/json",
      "Content-Length: " + Buffer.byteLength(payload),
      "",
      payload,
    ];
    client.write(headers.join("\r\n"));
    const chunks = [];
    for await (const chunk of client) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString("utf8");
    const sep = raw.indexOf("\r\n\r\n");
    const head = raw.slice(0, sep),
      data = raw.slice(sep + 4);
    return {
      status: Number(head.split(" ")[1]),
      data: head.includes("application/json") ? JSON.parse(data) : data,
    };
  };
}
