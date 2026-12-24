// Faqja e ndërtuar dhe API-ja lokale në një adresë, për provë nga telefoni.
import { readFile } from "node:fs/promises";
import { createServer, request as forward } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const dist = resolve(
  fileURLToPath(new URL("../apps/desktop/dist", import.meta.url)),
);
const port = Number(process.argv[2] ?? 5180);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};
const csp = (
  await readFile(new URL("../deploy/Caddyfile", import.meta.url), "utf8")
).match(/Content-Security-Policy "([^"]+)"/)[1];

createServer(async (req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
  } catch {
    return res.writeHead(400).end();
  }
  if (pathname.startsWith("/api/")) {
    const upstream = forward(
      {
        host: "127.0.0.1",
        port: 3000,
        path: req.url,
        method: req.method,
        headers: req.headers,
      },
      (reply) => {
        res.writeHead(reply.statusCode, reply.headers);
        reply.pipe(res);
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    return req.pipe(upstream);
  }
  const file = resolve(join(dist, pathname === "/" ? "index.html" : pathname));
  if (!["GET", "HEAD"].includes(req.method) || !file.startsWith(dist + sep))
    return res.writeHead(404).end();
  try {
    const body = await readFile(file);
    res
      .writeHead(200, {
        "Content-Type": types[extname(file)] ?? "application/octet-stream",
        "Content-Security-Policy": csp,
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex",
        "Cache-Control": "no-cache",
      })
      .end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(port, "127.0.0.1");
