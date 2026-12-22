// GET /api/geo-check?url=example.com : reads one public page and returns its GEO and SEO report.
// No paid services, no keys, nothing stored.
const { safeFetch, CheckError } = require("./_fetch.js");
const { analyse, parseRobots, robotsAllows } = require("./_analyse.js");

// A light limit per visitor. It resets when Vercel starts a fresh copy of the function.
const LIMIT = 40, WINDOW = 10 * 60 * 1000, hits = new Map();
function tooMany(ip, now = Date.now()) {
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  if (recent.length >= LIMIT) return true;
  recent.push(now); hits.set(ip, recent); return false;
}

function cleanAddress(input) {
  let s = String(input || "").trim();
  if (!s) throw new CheckError("bad_url", "Enter a website address, such as example.com.");
  if (s.length > 500) throw new CheckError("bad_url", "That address is too long.");
  const typed = /^[a-z][a-z0-9+.-]*:\/\//i.test(s);
  if (!typed) s = "https://" + s;
  let u;
  try { u = new URL(s); } catch { throw new CheckError("bad_url", "That doesn't look like a website address. Try something like example.com."); }
  if (!u.hostname.includes(".")) throw new CheckError("bad_url", `Enter the full web address, such as ${u.hostname.slice(0, 40) || "example"}.com, not only the name.`);
  u.hash = "";
  return { u, typed };
}

const NETWORK = { ENOTFOUND: "No website was found at that address. Check the spelling.", EAI_AGAIN: "That address couldn't be looked up. Try again in a moment.", ECONNREFUSED: "The website refused the connection.", ECONNRESET: "The website closed the connection." };

// Pages that stand in for the real one: security checks, block notices, parked domains
const STAND_IN = /^\s*(just a moment|attention required|access (to this page has been )?denied|pardon our interruption|are you a (robot|human)|verify(ing)? (that )?you are (a )?human|security (check|challenge)\b|bot verification|request (blocked|unsuccessful)|checking your browser|error 40[13])/i;
const isStandIn = (html) => { const title = (/<title[^>]*>([^<]{0,200})/i.exec(html) || [])[1] || ""; return STAND_IN.test(title) || (html.length < 60000 && /_cf_chl_opt|cf-chl-|_Incapsula_Resource|captcha-delivery\.com|px-captcha/i.test(html) && !/<article|<h1/i.test(html)); };
const SHORT_FAULTS = new Set(["ECONNRESET", "EAI_AGAIN", "ETIMEDOUT", "EPIPE", "ENETUNREACH", "UND_ERR_SOCKET"]);

async function open(u, typed, opts) {
  const tryOnce = async (address, o = opts) => {
    try { return await safeFetch(address, o); }
    catch (e) { if (!SHORT_FAULTS.has(e.code)) throw e; await new Promise((r) => setTimeout(r, 400)); return safeFetch(address, o); } // one retry for a dropped connection
  };
  try { return await tryOnce(u.href); }
  catch (e) {
    if (e instanceof CheckError) throw e;
    if (e.code === "ENOTFOUND" && u.hostname.split(".").length === 2) { const w = new URL(u.href); w.hostname = "www." + u.hostname; try { return await tryOnce(w.href); } catch { throw e; } }
    if (typed || e.code === "ENOTFOUND") throw e;
    const plain = new URL(u.href); plain.protocol = "http:";
    return tryOnce(plain.href, { ...opts, timeout: 6000 }); // no working HTTPS: the report says so
  }
}

// html: page source the visitor pasted, for pages this checker isn't allowed to open
async function check(input, opts = {}, html = "") {
  const { u, typed } = cleanAddress(input);
  if (html) {
    if (html.length > 3500000) throw new CheckError("bad_url", "That page source is too long to check.");
    if (!/<(html|head|body|title|p|div|h1)[\s>]/i.test(html)) throw new CheckError("bad_url", "That doesn't look like page source. In your browser, right-click the page, choose View page source, then copy everything.");
  }
  const page = html ? { url: u.href, status: 200, headers: { "content-type": "text/html" }, text: html, ms: 0, bytes: Buffer.byteLength(html), truncated: false } : await open(u, typed, opts);
  if (page.status >= 400) {
    throw new CheckError("refused", [401, 403, 405, 406, 429, 503].includes(page.status)
      ? `The website turned our checker away (error ${page.status}), so it can't be scored fairly. That is the site owner\u2019s choice, and this tool respects it. If you can open the page yourself, paste its source below.`
      : `The page returned error ${page.status}, so there is nothing to score.`);
  }
  if (!html && (page.headers["cf-mitigated"] || isStandIn(page.text))) throw new CheckError("refused", "The website showed our checker a security test or a block notice instead of the page, so it can't be scored fairly. If you can open the page yourself, paste its source below.");
  if (!/html/i.test(page.headers["content-type"] || "") && !/^\s*<(!doctype|html)/i.test(page.text)) throw new CheckError("not_html", "That address is a file, not a web page.");

  const origin = new URL(page.url).origin;
  const small = { ...opts, timeout: 5000, maxBytes: 500000, accept: "text/plain,*/*;q=0.5" };
  const get = (addr) => safeFetch(addr, small).catch(() => null);
  const isPage = (r) => /^\s*<(!doctype html|html)/i.test(r.text);
  const [rob, llm] = await Promise.all([get(origin + "/robots.txt"), get(origin + "/llms.txt")]);
  const robots = !rob || rob.status >= 500 || rob.status === 429 ? { state: "unknown" } : rob.status === 200 && !isPage(rob) ? { state: "found", text: rob.text } : { state: "none" };
  // Site owners can opt out by naming this checker in robots.txt
  if (!html && robots.state === "found" && /^\s*user-agent\s*:\s*geocheck\b/im.test(robots.text) && !robotsAllows(parseRobots(robots.text), "GEOCheck", new URL(page.url).pathname)) throw new CheckError("refused", "The site's owner has asked this checker not to read it.");
  const listed = robots.state === "found" ? (/^\s*sitemap\s*:\s*(\S+)/im.exec(robots.text) || [])[1] : null;
  let sm = null;
  try { sm = await get(new URL(listed || "/sitemap.xml", origin).href); } catch {}
  const sitemap = !!sm && sm.status === 200 && (/<(urlset|sitemapindex)\b/i.test(sm.text) || /\.gz(\?|$)/i.test(sm.url) || (!!listed && !isPage(sm)));
  return analyse({ url: page.url, html: page.text, headers: page.headers, robots, sitemap, llms: !!llm && llm.status === 200 && !isPage(llm) && llm.text.trim().length > 20, ms: page.ms, bytes: page.bytes, truncated: page.truncated, pasted: !!html });
}

function readBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return Promise.resolve(req.body); // Vercel has already read it
  if (req.body) return Promise.resolve(JSON.parse(String(req.body)));
  return new Promise((ok, no) => { const c = []; let n = 0; req.on("data", (d) => { n += d.length; if (n > 4400000) { no(new CheckError("bad_url", "That page source is too long to check.")); req.destroy(); } else c.push(d); }); req.on("end", () => { try { ok(JSON.parse(Buffer.concat(c).toString("utf8"))); } catch { no(new CheckError("bad_url", "That request couldn't be read.")); } }); req.on("error", no); });
}

module.exports = async (req, res) => {
  const send = (status, body, cache) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", cache || "no-store");
    res.setHeader("X-Robots-Tag", "noindex");
    res.end(JSON.stringify(body));
  };
  if (req.method !== "GET" && req.method !== "POST") { res.setHeader("Allow", "GET, POST"); return send(405, { error: "Use GET or POST." }); }
  const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "local").split(",")[0].trim();
  if (tooMany(ip)) return send(429, { error: "That's a lot of checks. Please wait ten minutes and try again." });
  try {
    if (req.method === "POST") { const b = await readBody(req); return send(200, await check(b.url, {}, String(b.html || ""))); }
    const url = new URL(req.url, "http://localhost").searchParams.get("url");
    send(200, await check(url), "public, max-age=0, s-maxage=300");
  } catch (e) {
    if (e instanceof CheckError) return send(e.code === "bad_url" || e.code === "private" ? 400 : 422, { error: e.message, code: e.code });
    if (!NETWORK[e.code]) console.error("geo-check", e.code || "", e.message);
    send(422, { error: NETWORK[e.code] || (/CERT|SSL|TLS/i.test(e.code || "") ? "The website's security certificate isn't valid, so it couldn't be opened." : "The website couldn't be read. Try again in a moment."), code: "network" });
  }
};
module.exports.check = check;
module.exports.cleanAddress = cleanAddress;
module.exports.shared = { open, isStandIn, readBody, tooMany, NETWORK };
module.exports.config = { maxDuration: 30 };
