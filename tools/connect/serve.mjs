// Serves the campus folder on http://localhost:5173 with the security rules from campus/vercel.json, so tests meet the same limits as the real site.
import http from "http"; import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
const root = fileURLToPath(new URL("../../campus", import.meta.url)), rules = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"))).headers;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".txt": "text/plain", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/manifest+json" };
http.createServer((q, r) => {
  const p = new URL(q.url, "http://x").pathname, f = path.join(root, path.normalize(decodeURIComponent(p === "/" ? "/index.html" : p)));
  const ok = f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile(), file = ok ? f : path.join(root, "404.html"), H = { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" };
  for (const { source, headers } of rules) if (new RegExp("^" + source + "$").test(p)) for (const { key, value } of headers) if (key !== "Strict-Transport-Security") H[key] = value.replace("; upgrade-insecure-requests", "");
  r.writeHead(ok ? 200 : 404, H); fs.createReadStream(file).pipe(r);
}).listen(5173, "127.0.0.1", () => console.log("http://localhost:5173"));
