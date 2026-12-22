// Tests for GEO Check. Run: node --test tools/test-geo.js
const test = require("node:test"), assert = require("node:assert"), http = require("http"), fs = require("fs"), path = require("path"), zlib = require("zlib");
const { analyse, parse, countWords, parseRobots, robotsAllows } = require("../api/_analyse.js");
const { isPublicIp, safeFetch } = require("../api/_fetch.js");
const handler = require("../api/geo-check.js");
const run = (html, extra = {}) => analyse({ url: "https://example.com/", html, robots: { state: "none" }, sitemap: false, llms: false, now: new Date("2026-12-22"), ...extra });
const by = (r, id) => [...r.checks, ...r.items, ...r.gate, ...r.risks].find((c) => c.id === id);

const HOME = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
test("SEO weights add up to 100", () => assert.equal(run("<html></html>").checks.reduce((s, c) => s + c.weight, 0), 100));
test("follows the rubric: items, grades and what counts", () => {
  const r = run("<html></html>");
  assert.deepEqual(r.gate.map((x) => x.id + x.grade), ["A1D", "A2D"]);
  assert.deepEqual(r.items.map((x) => x.id + x.grade), ["B1O", "B2O", "B3C", "C1O", "C2C", "C3O", "C4O", "C5C"]);
  assert.deepEqual(r.risks.map((x) => x.id), ["B4", "C6", "D1", "D2", "D3", "D4", "D5"]);
  assert.deepEqual(r.readiness, { score: 0, max: 12 });
  assert.deepEqual(r.items.filter((x) => !x.auto).map((x) => [x.id, x.score]), [["B2", null], ["B3", null]]);
});
test("every gap comes with a fix, and passes don't", () => {
  for (const r of [run("<html></html>"), run(HOME)]) {
    for (const c of r.checks) assert.equal(!!c.fix, c.status !== "pass", c.id);
    for (const c of r.items.filter((x) => x.auto)) assert.equal(!!c.fix, c.score !== 2, c.id);
    for (const c of r.gate) assert.equal(!!c.fix, c.state !== "open", c.id);
  }
});
test("a JavaScript shell fails the access gate", () => {
  const r = run('<html><body><div id="root"></div><script>var a="many words in here that must not count";</script></body></html>');
  assert.equal(r.facts.words, 0); assert.equal(by(r, "A2").state, "blocked"); assert.equal(r.access, "blocked");
});
test("one blocked answer crawler fails the gate, a blocked training crawler doesn't", () => {
  const t = (bot) => by(run(HOME, { robots: { state: "found", text: `User-agent: ${bot}\nDisallow: /` } }), "A1").state;
  for (const b of ["OAI-SearchBot", "Claude-User", "PerplexityBot"]) assert.equal(t(b), "blocked", b);
  for (const b of ["GPTBot", "ClaudeBot", "Google-Extended"]) assert.equal(t(b), "open", b);
});
test("dates: visible and recent, visible and old, hidden, none", () => {
  const s = (h) => by(run(h), "C4").score;
  assert.equal(s("<p>Last updated: 3 March 2026</p>"), 2); assert.equal(s("<p>Updated December 2026</p>"), 2); assert.equal(s('<time datetime="2026-10-01">Oct</time>'), 2);
  assert.equal(s("<p>Published March 4, 2023</p>"), 1); assert.equal(s('<meta property="article:modified_time" content="2026-11-01">'), 1); assert.equal(s("<p>Since 1999</p>"), 0);
});
test("quotations, statistics and sources are all needed for full marks", () => {
  const q = "<blockquote>A real quotation from a customer.</blockquote>", n = "<p>40% of 1,200 users in 14 cities</p>", l = '<a href="https://a.org/x">a</a><a href="https://b.org/y">b</a>';
  const s = (h) => by(run(h), "C5").score;
  assert.equal(s(q + n + l), 2); assert.equal(s(q + n), 1); assert.equal(s("<p>hello</p>"), 0);
  assert.equal(s(q + n + '<a href="https://linkedin.com/in/x">a</a><a href="https://x.com/y">b</a>'), 1);
});
test("the site's own home page", () => {
  const r = run(HOME, { robots: { state: "found", text: fs.readFileSync(path.join(__dirname, "../robots.txt"), "utf8") }, sitemap: true, llms: true });
  console.log("own site:", r.access, r.readiness, "SEO", r.seo, r.items.filter((c) => c.auto).map((c) => `${c.id} ${c.score}: ${c.found}`), r.risks.map((c) => `${c.id} ${c.flag}: ${c.found}`));
  assert.equal(r.access, "open"); assert.ok(r.readiness.score >= 8 && r.seo >= 70);
});
test("HTML quirks", () => {
  const p = parse(`<!-- <h1>no</h1> --><HTML lang=en><title>A &amp; B</title><h1 class="a>b">Real <b>one</b></h1><img src=x alt=""><img src=y><p>One<p>Two</p><svg><title>icon</title></svg><a href='/x'>Go</a>`);
  assert.equal(p.title, "A & B"); assert.equal(p.lang, "en"); assert.deepEqual(p.headings.map((h) => [h.level, h.text]), [[1, "Real one"]]);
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
test("noindex and blocked search engines cap the SEO score", () => {
  assert.ok(run(HOME, { robots: { state: "found", text: "User-agent: *\nDisallow: /" } }).seo <= 30);
  assert.ok(run(HOME.replace("<head>", '<head><meta name="robots" content="noindex">')).seo <= 30);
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
  assert.equal(x.title, "A test page here"); assert.ok(x.url.endsWith("/home")); assert.equal(by(x, "sitemap").status, "pass"); assert.match(x.extras.find((e) => e.name === "llms.txt").found, /Not found/);
  assert.equal(x.bots.find((b) => b.name === "GPTBot").allowed, false);
}));
test("size limit, slow sites, loops and refusals", () => serve((q, r) => {
  if (q.url === "/bomb") { r.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" }); return r.end(zlib.gzipSync(Buffer.alloc(6e7, "a"))); }
  if (q.url === "/slow") return;
  if (q.url === "/loop") { r.writeHead(301, { location: "/loop" }); return r.end(); }
  r.writeHead(403); r.end("no");
}, async (base) => {
  const o = { allowPrivate: true };
  const b = await safeFetch(base + "/bomb", o); assert.equal(b.bytes, 3000000); assert.equal(b.truncated, true);
  await assert.rejects(safeFetch(base + "/slow", { ...o, timeout: 300 }), { code: "timeout" });
  await assert.rejects(safeFetch(base + "/loop", o), { code: "redirect" });
  await assert.rejects(handler.check(base + "/x", o), { code: "refused" });
}));
test("security pages are refused, not scored", () => serve((q, r) => {
  r.writeHead(200, { "content-type": "text/html" });
  r.end({ "/a": "<title>Just a moment...</title><p>Checking</p>", "/b": "<title>Access Denied</title>", "/c": "<script>window._cf_chl_opt={}</script>", "/shell": '<title>Ion Exchange</title><div id="root"></div><script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script>', "/ok": "<title>How security checks work</title><h1>Hi</h1>" }[q.url] || "");
}, async (base) => {
  for (const p of ["/a", "/b", "/c"]) await assert.rejects(handler.check(base + p, { allowPrivate: true }), { code: "refused" }, p);
  assert.equal((await handler.check(base + "/shell", { allowPrivate: true })).access, "blocked"); // Cloudflare adds that script to ordinary pages too
  assert.equal((await handler.check(base + "/ok", { allowPrivate: true })).title, "How security checks work");
}));
test("site owners can opt out", () => serve((q, r) => { if (q.url === "/robots.txt") return r.end("User-agent: GEOCheck\nDisallow: /"); r.writeHead(200, { "content-type": "text/html" }); r.end("<title>x</title>"); }, async (base) => {
  await assert.rejects(handler.check(base, { allowPrivate: true }), { code: "refused" });
}));
test("a dropped connection gets one more try", () => { let n = 0; return serve((q, r) => { if (q.url === "/" && !n++) return q.socket.destroy(); r.writeHead(q.url === "/" ? 200 : 404, { "content-type": "text/html" }); r.end("<title>back</title>"); }, async (base) => { assert.equal((await handler.check(base + "/", { allowPrivate: true })).title, "back"); }); });
test("pasted source is scored without opening the page", () => { let opened = false; return serve((q, r) => { if (q.url === "/page") opened = true; r.writeHead(404); r.end(); }, async (base) => {
  const x = await handler.check(base + "/page", { allowPrivate: true }, "<html><title>Pasted page</title><h1>What is a pasted page?</h1><p>hello</p></html>");
  assert.equal(x.title, "Pasted page"); assert.equal(opened, false); assert.match(x.notes[0], /pasted/);
  await assert.rejects(handler.check(base, { allowPrivate: true }, "just some words"), { code: "bad_url" });
}); });
test("robots.txt names with a version still count, as Google reads them", () => { assert.equal(robotsAllows(parseRobots("User-agent: GPTBot/1.0\nDisallow: /"), "GPTBot", "/"), false); });
test("teaser links to other articles aren't this page's questions", () => {
  assert.equal(by(run('<title>City news</title><h1>Council meets</h1><h3><a href="/other">What made Joker so popular?</a></h3><a href="/x"><h3>Why is bread so dear?</h3></a>'), "C1").score, 0);
  assert.equal(by(run('<h2><a href="#a">What is GEO?</a></h2><h2>How does it work?</h2>'), "C1").score, 2);
  assert.equal(by(run("<title>15 Helpful Tips to Overcome Binge Watching</title>"), "C1").score, 2);
});
test("addresses people type", () => {
  assert.equal(handler.cleanAddress(" Example.com/a#b ").u.href, "https://example.com/a");
  for (const s of ["", "zomato", "not a site", "x".repeat(600)]) assert.throws(() => handler.cleanAddress(s), { code: "bad_url" });
});

// ---------- faults found by checking real sites by hand, December 2026 ----------
test("visitor surveys and slogans aren't questions people ask (GOV.UK, Stripe)", () => {
  const s = (h) => by(run(h), "C1").score;
  assert.equal(s("<h2>Is this page useful?</h2><h2>Did you find what you were looking for?</h2>"), 0);
  assert.equal(s("<h2>150K+ users have their best day ever on Stripe.</h2>"), 0);
  assert.equal(s("<h2>Compare the differences between a sole trader and a limited company</h2>"), 1);
  assert.equal(s("<h2>What is GEO?</h2><h3>Why is GEO important?</h3>"), 2);
});
test("footer links, widgets and sister sites aren't sources (GOV.UK, Dr. Reddy's)", () => {
  const found = (h) => by(run(h), "C5").found;
  assert.match(found('<footer><a href="https://a.org">a</a><a href="https://b.org">b</a></footer>'), /links to outside sources/);
  assert.match(found('<a href="https://example.co.uk">uk</a><a href="https://example.au">au</a><a href="https://x.onelink.me/1">app</a>'), /links to outside sources/);
  assert.doesNotMatch(found('<header>x</header><main><a href="https://a.org">a</a><a href="https://b.org">b</a></main>'), /links to outside sources/);
});
test("dates as sites really print them (HubSpot, Wikipedia)", () => {
  const s = (h) => by(run(h), "C4").score;
  assert.equal(s("<p>Updated: <time>11/18/26</time></p>"), 2); assert.equal(s("<p>Last updated 18/11/2026</p>"), 2); assert.equal(s("<p>Updated 03.02.2021</p>"), 1);
  assert.equal(s("<li>This page was last edited on 19 December 2026, at 10:14 (UTC).</li>"), 2);
});
test("straight quotation marks count, short titles don't (Wikipedia)", () => {
  const n = (h) => /quotations/.test(by(run(h), "C5").found);
  assert.equal(n('<p>He said "this is a proper quotation with plenty of words in it".</p>'), false);
  assert.equal(n("<p>See \u201cA Short Title Of Some Report\u201d for more.</p>"), true);
});
test("an article needn't carry the publisher's name in its title (HubSpot)", () => {
  assert.equal(by(run('<title>What is GEO?</title><meta property="og:site_name" content="HubSpot"><p>HubSpot has a guide.</p><a href="https://linkedin.com/company/hubspot">in</a>'), "B1").score, 2);
  assert.equal(by(run("<p>Written by: Zoe Ashbridge</p>"), "D4").flag, "clear");
});

// ---------- citation tracker ----------
const G = require("../js/geo-stats.js");
test("one publisher, one key", () => {
  for (const s of ["https://www.nerdwallet.com/best/apps", "nerdwallet.com", "NerdWallet", " www.NerdWallet.com ", "blog.nerdwallet.com"]) assert.equal(G.key(s), "nerdwallet", s);
  assert.equal(G.key("https://rbi.org.in/x"), "rbi"); assert.equal(G.key("The New York Times"), "newyorktimes"); assert.notEqual(G.key("a-site.vercel.app"), G.key("b-site.vercel.app"));
  assert.deepEqual([...G.list("1. a.com\n- b.com, a.com\n\n").keys()], ["a", "b"]); assert.equal(G.key("3m.com"), "3m");
});
test("Wilson intervals match the paper's own figures", () => {
  const r = (h, n) => { const w = G.wilson(h, n); return [w.rate, w.low, w.high].map((x) => Math.round(x * 100)); };
  assert.deepEqual(r(16, 33), [48, 33, 65]); // Finding 6
  assert.deepEqual(r(6, 20), [30, 15, 52]); // Section 4.5, second check
  assert.equal(G.wilson(0, 0), null);
});
test("tracker totals", () => {
  const run = (tool, shown, named = "", accuracy = "") => ({ tool, question: "q", shown, named, asked: !!named, accuracy });
  const r = G.summary([run("Gemini", "me.com\nb.com", "Wirecutter\nb.com"), run("Gemini", "b.com\nc.com"), run("Gemini", ""), run("Claude", "me.com", "me.com", "wrong")], "https://www.me.com/");
  const g = r.tools[0]; assert.equal(g.hits, 1); assert.equal(g.runs, 3); assert.equal(g.short, 0); assert.equal(r.all.short, 1);
  assert.ok(Math.abs(g.stability - (1 / 3 + 0 + 0) / 3) < 1e-9); assert.equal(g.recall, 0.5); assert.equal(g.extra, 1);
  assert.equal(r.uncredited, 1); assert.deepEqual(r.accuracy, { wrong: 1 }); assert.deepEqual(r.sources[0].runs, 2);
});
test("backups survive a round trip", () => {
  const runs = [{ date: "2026-12-22", tool: "Grok", question: '=1+1, "why"?', shown: "a.com\nb.com", asked: true, named: "-x", accuracy: "right" }];
  assert.deepEqual(G.fromCsv(G.toCsv("me.com", runs)), { site: "me.com", runs }); assert.throws(() => G.fromCsv("a,b\n1,2"));
});

test("a menu that is never closed ends with the box around it", () => {
  const words = "Our university teaches many subjects to many students every year. ".repeat(40);
  const page = (nav) => `<html><body><div><header><div>${nav}</div></header></div><div><p>${words}</p></div></body></html>`;
  const closed = parse(page("<nav><a href='/a'>Menu item</a></nav>")).main, unclosed = parse(page("<nav><a href='/a'>Menu item</a>")).main;
  assert.ok(countWords(closed) > 300); assert.equal(countWords(unclosed), countWords(closed));
  assert.ok(countWords(parse(`<html><body><div><nav>Menu item<p>${words}</p></div><p>After it</p></body></html>`).main) < 5); // still a menu while its box is open
});

const me = require("../api/about-me.js");
test("about me: names and organisations are matched fairly", () => {
  const p = me.present;
  assert.equal(p("I am Asha Rao, a student", "asha rao"), "yes"); assert.equal(p("Rao, Asha", "Asha Rao"), "partly"); assert.equal(p("Asha Raoji", "Asha Rao"), "no");
  assert.equal(p("BBA at OP Jindal Global University", "O.P. Jindal Global University"), "yes"); assert.equal(p("Jos\u00e9 \u00c1lvarez", "Jose Alvarez"), "yes");
  assert.equal(p("Johnson and Johnson", "Johnson & Johnson"), "yes"); assert.equal(p("\u0c24\u0c47\u0c1c\u0c3f\u0c24\u0c4d is here", "\u0c24\u0c47\u0c1c\u0c3f\u0c24\u0c4d"), "yes"); assert.equal(p("anything", ""), null);
});
test("about me: reports only the facts that were typed", () => serve((q, r) => {
  if (q.url === "/robots.txt") return r.end("User-agent: PerplexityBot\nDisallow: /");
  if (q.url === "/gone") { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": "text/html" }); r.end(`<title>Asha Rao</title><script type="application/ld+json">{"@type":"Person","telephone":"+91 99999 12345"}</script><p>Asha Rao studies at Example University. Call 99999 12345. ${"word ".repeat(40)}</p><a href="https://github.com/asha">GitHub</a>`);
}, async (base) => {
  const o = { allowPrivate: true }, x = await me.read({ name: "Asha Rao", org: "Example University", role: "Designer", url: base, others: ["github.com/asha", "https://blog.example"] }, o);
  assert.deepEqual(x.found, { name: "yes", role: "no", org: "yes", city: null }); assert.equal(x.person, true); assert.equal(x.aiBlocked, true); assert.equal(x.linked, 1); assert.equal(x.others, 2);
  assert.ok(!JSON.stringify(x).includes("99999")); // nothing else from the page comes back
  await assert.rejects(me.read({ name: "Asha Rao", url: "https://www.linkedin.com/in/asha" }, o), { code: "signin" }); await assert.rejects(me.read({ name: "Asha Rao", url: base + "/gone" }, o), { code: "gone" });
  await assert.rejects(me.read({ name: "", url: base }, o), { code: "bad_url" }); await assert.rejects(me.read({ name: "Asha Rao", url: "http://127.0.0.1/" }), { code: "private" });
}));
