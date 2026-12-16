#!/usr/bin/env node
// Puts an openIMIS frontend under /front/ and proxies /api to a backend, like nginx in a
// deployment. For assemblies still on Create React App (no vite.config.js, hence no
// `vite preview`), whose own dev-server proxy is hard-wired to package.json "proxy":
// the frontend is a build folder, or the URL of a react-scripts dev server whose
// requests are passed through (start-uat-stack.sh).
//
//   node scripts/serve-front.mjs <build dir | http://localhost:3002> [--port 3001] [--api http://localhost:8001] [--base /front]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const argv = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const front = argv[0] ?? "build";
const devServer = /^https?:\/\//.test(front) ? new URL(front) : null;
const root = devServer ? null : path.resolve(front);
const port = Number(opt("port", process.env.UAT_FRONTEND_PORT ?? 3001));
const api = new URL(opt("api", process.env.UAT_API_TARGET ?? "http://localhost:8001"));
const base = opt("base", "/front").replace(/\/$/, "");

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".map": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".txt": "text/plain",
};

function proxy(req, res, target = api) {
  // Django admin keeps csrf_protect: present the API's own origin, as behind nginx
  // where the browser and the API share one origin (see vite.uat.config.mjs).
  const headers = { ...req.headers, host: target.host };
  if (headers.origin) headers.origin = target.origin;
  const upstream = http.request(
    { hostname: target.hostname, port: target.port, path: req.url, method: req.method, headers },
    (up) => {
      res.writeHead(up.statusCode, up.headers);
      up.pipe(res);
    },
  );
  upstream.on("error", (e) => {
    res.writeHead(502, { "content-type": "text/plain" });
    res.end(`${target.origin} unreachable: ${e.message}`);
  });
  req.pipe(upstream);
}

function serveFile(res, file) {
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return proxy(req, res);
    if (devServer) return proxy(req, res, devServer);
    if (url.pathname === "/" || url.pathname === base) {
      res.writeHead(301, { location: `${base}/` });
      return res.end();
    }
    if (!url.pathname.startsWith(`${base}/`)) {
      res.writeHead(404);
      return res.end();
    }
    const rel = decodeURIComponent(url.pathname.slice(base.length + 1));
    const file = path.join(root, rel);
    if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return serveFile(res, file);
    // A client-side route: the single-page app's index.
    return serveFile(res, path.join(root, "index.html"));
  })
  .listen(port, () => console.log(`Serving ${devServer?.origin ?? root} at http://localhost:${port}${base}/, /api -> ${api.origin}`));
