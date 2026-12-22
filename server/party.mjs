#!/usr/bin/env node
// The watch-party server for mystery.
//
// A y-websocket server (the same protocol the page's provider speaks), with
// the limits a public server needs, and nothing kept about anyone:
//
// - only rooms named like the page names them (mystery-<id>) are served
// - only pages from ALLOWED_ORIGINS may connect, if it's set
// - messages are size- and rate-limited per connection, and rooms and the
//   server have a cap on connections
// - nothing is written to disk, no addresses are logged, and a room's
//   document (the film and the playback state) is dropped from memory once
//   the room has been empty for ROOM_TTL_MINUTES
//
// Settings, all from the environment:
//   HOST              where to listen (default 127.0.0.1: put it behind a
//                     TLS proxy such as Caddy; use 0.0.0.0 in a container)
//   PORT              default 1234
//   ALLOWED_ORIGINS   comma-separated, e.g.
//                     https://liambeckman.com,http://localhost:5173
//                     (unset: any origin, which is fine for local dev only)
//   MAX_PER_ROOM      default 50
//   MAX_CONNECTIONS   default 1000
//   ROOM_TTL_MINUTES  default 30
import http from "node:http";

import { docs, setupWSConnection } from "@y/websocket-server/utils";
import { WebSocketServer } from "ws";

const env = (name, fallback) => process.env[name] ?? fallback;
const HOST = env("HOST", "127.0.0.1");
const PORT = Number(env("PORT", 1234));
const ORIGINS = env("ALLOWED_ORIGINS", "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
const MAX_PER_ROOM = Number(env("MAX_PER_ROOM", 50));
const MAX_CONNECTIONS = Number(env("MAX_CONNECTIONS", 1000));
const ROOM_TTL = Number(env("ROOM_TTL_MINUTES", 30)) * 60_000;

/** Rooms the page makes: see newRoomId in src/party-link.ts. */
const ROOM = /^\/mystery-[a-z0-9]{8,32}$/;

// Per connection: bursts of up to 60 messages, then 20 a second. Reactions
// are limited in the page to a handful a second; this is for anyone who
// doesn't use the page.
const BURST = 60;
const PER_SECOND = 20;

const server = http.createServer((req, res) => {
  if (req.url === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end(`ok ${docs.size} rooms\n`);
    return;
  }
  res.writeHead(404);
  res.end();
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

const refuse = (socket, status) => {
  socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
};

server.on("upgrade", (req, socket, head) => {
  const path = (req.url ?? "").split("?")[0];
  if (!ROOM.test(path)) return refuse(socket, "404 Not Found");
  if (ORIGINS.length && !ORIGINS.includes(req.headers.origin ?? "")) {
    return refuse(socket, "403 Forbidden");
  }
  if (wss.clients.size >= MAX_CONNECTIONS) {
    return refuse(socket, "503 Service Unavailable");
  }
  const room = docs.get(path.slice(1));
  if (room && room.conns.size >= MAX_PER_ROOM) {
    return refuse(socket, "503 Service Unavailable");
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws, req) => {
  // Rate limit: close (1008, policy) anyone sending faster than the page
  // ever would. The check runs before y-websocket's own listener.
  let tokens = BURST;
  let last = Date.now();
  ws.on("message", () => {
    const now = Date.now();
    tokens = Math.min(BURST, tokens + ((now - last) / 1000) * PER_SECOND);
    last = now;
    tokens -= 1;
    if (tokens < 0) ws.close(1008, "Too many messages");
  });
  setupWSConnection(ws, req, { docName: (req.url ?? "").split("?")[0].slice(1) });
});

// Forget rooms that have been empty for a while. (y-websocket keeps every
// room in memory forever unless it's persisting to disk, which we don't.)
const emptySince = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [name, doc] of docs) {
    if (doc.conns.size > 0) {
      emptySince.delete(name);
      continue;
    }
    const since = emptySince.get(name) ?? now;
    emptySince.set(name, since);
    if (now - since >= ROOM_TTL) {
      docs.delete(name);
      emptySince.delete(name);
      doc.destroy();
    }
  }
}, 60_000).unref();

server.listen(PORT, HOST, () => {
  const origins = ORIGINS.length ? ORIGINS.join(", ") : "any origin";
  console.log(`mystery party server on ${HOST}:${PORT}, for ${origins}`);
});

const stop = () => {
  for (const ws of wss.clients) ws.close(1001, "Server restarting");
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
