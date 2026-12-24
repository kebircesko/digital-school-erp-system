const http = require("node:http");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

const TYPES = {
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
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; frame-src 'none'; frame-ancestors 'none'; worker-src 'self' blob:; font-src 'self' data: blob:";

// Faqja dhe API-ja në një adresë. Dëgjon vetëm në këtë kompjuter; nga jashtë hyhet
// përmes tunelit HTTPS, prandaj pranohet vetëm adresa publike e konfiguruar.
function createWeb({ dist, apiPort, publicHost }) {
  return http.createServer(async (req, res) => {
    const host = String(req.headers.host ?? "").replace(/:\d+$/, "");
    if (!["127.0.0.1", "localhost", publicHost()].includes(host))
      return res.writeHead(421).end();
    let pathname;
    try {
      pathname = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
    } catch {
      return res.writeHead(400).end();
    }
    if (pathname.startsWith("/api/")) {
      const upstream = http.request(
        {
          host: "127.0.0.1",
          port: apiPort,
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
      res.on("close", () => upstream.destroy());
      return req.pipe(upstream);
    }
    const file = path.resolve(
      path.join(dist, pathname === "/" ? "index.html" : pathname),
    );
    if (
      !["GET", "HEAD"].includes(req.method) ||
      !file.startsWith(dist + path.sep)
    )
      return res.writeHead(404).end();
    try {
      const body = await readFile(file);
      res
        .writeHead(200, {
          "Content-Type":
            TYPES[path.extname(file)] ?? "application/octet-stream",
          "Content-Security-Policy": CSP,
          "X-Content-Type-Options": "nosniff",
          "X-Robots-Tag": "noindex",
          "Cache-Control": pathname.startsWith("/assets/")
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        })
        .end(req.method === "HEAD" ? undefined : body);
    } catch {
      res.writeHead(404).end();
    }
  });
}
module.exports = { createWeb };
