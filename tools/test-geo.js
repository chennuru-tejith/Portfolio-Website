// Tests for GEO Check. Run: node --test tools/test-geo.js
const test = require("node:test"), assert = require("node:assert"), http = require("http"), fs = require("fs"), path = require("path"), zlib = require("zlib");
const { analyse, parse, parseRobots, robotsAllows } = require("../api/_analyse.js");
const { isPublicIp, safeFetch } = require("../api/_fetch.js");
const handler = require("../api/geo-check.js");
const run = (html, extra = {}) => analyse({ url: "https://example.com/", html, robots: { state: "none" }, sitemap: false, llms: false, now: new Date("2026-12-22"), ...extra });
const by = (r, id) => r.checks.find((c) => c.id === id);

test("weights add up to 100 for each score", () => {
  const r = run("<html></html>");
  for (const k of ["geo", "seo"]) assert.equal(r.checks.filter((c) => c.kind === k).reduce((s, c) => s + c.weight, 0), 100);
});
test("every gap comes with a fix, and passes don't", () => {
  for (const c of run("<html></html>").checks) assert.equal(!!c.fix, c.status !== "pass", c.id);
});
test("a JavaScript shell scores badly on readable text", () => {
  const r = run('<html><body><div id="root"></div><script>var a="many words in here that must not count";</script></body></html>');
  assert.equal(r.facts.words, 0); assert.equal(by(r, "raw-text").status, "fail");
});
test("the site's own home page scores well", () => {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const r = run(html, { robots: { state: "found", text: fs.readFileSync(path.join(__dirname, "../robots.txt"), "utf8") }, sitemap: true, llms: true });
  console.log("own site:", r.scores, r.checks.filter((c) => c.status !== "pass").map((c) => `${c.id}: ${c.found}`));
  assert.ok(r.scores.geo >= 60 && r.scores.seo >= 70);
});
test("HTML quirks", () => {
  const p = parse(`<!-- <h1>no</h1> --><HTML lang=en><title>A &amp; B</title><h1 class="a>b">Real <b>one</b></h1><img src=x alt=""><img src=y><p>One<p>Two</p><svg><title>icon</title></svg><a href='/x'>Go</a>`);
  assert.equal(p.title, "A & B"); assert.equal(p.lang, "en"); assert.deepEqual(p.headings, [{ level: 1, text: "Real one" }]);
  assert.equal(p.images.filter((i) => "alt" in i).length, 1); assert.deepEqual(p.paragraphs, ["One", "Two"]); assert.equal(p.anchors[0].text, "Go");
});
test("awkward HTML finishes quickly", () => {
  for (const s of ["<a ".repeat(200000), '<a href="'.repeat(100000), "<".repeat(500000), "<script>".repeat(100000), "<p>".repeat(200000), "&#".repeat(300000), "1,".repeat(300000), "\u201c".repeat(200000)]) {
    const t = Date.now(); run(s); assert.ok(Date.now() - t < 3000, s.slice(0, 8) + " " + (Date.now() - t));
  }
});
test("robots.txt rules", () => {
  const r = parseRobots("User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nUser-agent: Bingbot\nDisallow: /private\nAllow: /private/ok$\n");
  assert.equal(robotsAllows(r, "PerplexityBot", "/"), false); assert.equal(robotsAllows(r, "gptbot", "/"), true);
  assert.equal(robotsAllows(r, "Bingbot", "/private/x"), false); assert.equal(robotsAllows(r, "Bingbot", "/private/ok"), true);
  assert.equal(robotsAllows(parseRobots("User-agent: *\nDisallow:"), "x", "/"), true);
});
test("blocking everything caps the scores", () => {
  const r = run(fs.readFileSync(path.join(__dirname, "../index.html"), "utf8"), { robots: { state: "found", text: "User-agent: *\nDisallow: /" } });
  assert.ok(r.scores.geo <= 30 && r.scores.seo <= 30); assert.equal(r.notes.length, 2);
});
test("private addresses are refused", async () => {
  for (const ip of ["127.0.0.1", "10.1.1.1", "169.254.169.254", "192.168.0.1", "100.100.1.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1"]) assert.equal(isPublicIp(ip), false, ip);
  for (const ip of ["8.8.8.8", "76.76.21.21", "2606:4700::1111"]) assert.equal(isPublicIp(ip), true, ip);
  for (const a of ["http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:169.254.169.254]/", "http://localhost/", "http://a:b@example.com/", "https://example.com:8443/", "file:///etc/passwd"]) await assert.rejects(safeFetch(a, { timeout: 3000 }), (e) => ["private", "bad_url"].includes(e.code), a);
});
const serve = async (fn, go) => { const s = http.createServer(fn).listen(0, "127.0.0.1"); await new Promise((r) => s.once("listening", r)); try { await go(`http://127.0.0.1:${s.address().port}`); } finally { s.closeAllConnections(); s.close(); } };
test("reads a live site, with gzip, redirects, robots.txt and sitemap", () => serve((q, r) => {
  if (q.url === "/") { r.writeHead(302, { location: "/home" }); return r.end(); }
  if (q.url === "/home") { r.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }); return r.end(zlib.gzipSync("<html lang=en><title>A test page here</title><h1>Hi</h1><p>hello world</p>")); }
  if (q.url === "/robots.txt") return r.end("User-agent: GPTBot\nDisallow: /\nSitemap: /map.xml");
  if (q.url === "/map.xml") return r.end("<urlset></urlset>");
  r.writeHead(404); r.end();
}, async (base) => {
  const x = await handler.check(base, { allowPrivate: true });
  assert.equal(x.title, "A test page here"); assert.ok(x.url.endsWith("/home")); assert.equal(by(x, "sitemap").status, "pass"); assert.equal(by(x, "llms").status, "fail");
  assert.equal(x.bots.find((b) => b.name === "GPTBot").allowed, false);
}));
test("size limit, slow sites, loops and refusals", () => serve((q, r) => {
  if (q.url === "/bomb") { r.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }); return r.end(zlib.gzipSync(Buffer.alloc(3e7, "a"))); }
  if (q.url === "/slow") return;
  if (q.url === "/loop") { r.writeHead(301, { location: "/loop" }); return r.end(); }
  r.writeHead(403); r.end("no");
}, async (base) => {
  const o = { allowPrivate: true };
  const b = await safeFetch(base + "/bomb", o); assert.equal(b.bytes, 1500000); assert.equal(b.truncated, true);
  await assert.rejects(safeFetch(base + "/slow", { ...o, timeout: 300 }), { code: "timeout" });
  await assert.rejects(safeFetch(base + "/loop", o), { code: "redirect" });
  await assert.rejects(handler.check(base + "/x", o), { code: "refused" });
}));
test("addresses people type", () => {
  assert.equal(handler.cleanAddress(" Example.com/a#b ").u.href, "https://example.com/a");
  for (const s of ["", "zomato", "not a site", "x".repeat(600)]) assert.throws(() => handler.cleanAddress(s), { code: "bad_url" });
});
