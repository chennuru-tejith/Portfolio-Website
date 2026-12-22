// Runs the site and the GEO Check function together on your computer: node tools/dev-server.js, then open http://localhost:5173
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), api = require("../api/geo-check.js");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".pdf": "application/pdf", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml" };
http.createServer((req, res) => {
  const p = new URL(req.url, "http://localhost").pathname;
  if (p === "/api/geo-check") return api(req, res);
  if (p === "/api/about-me") return require("../api/about-me.js")(req, res);
  const file = path.join(root, path.normalize(decodeURIComponent(p === "/" ? "/index.html" : p)));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end("Not found"); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }); fs.createReadStream(file).pipe(res);
}).listen(5173, "127.0.0.1", () => console.log("http://localhost:5173"));
