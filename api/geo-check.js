// GET /api/geo-check?url=example.com : reads one public page and returns its GEO and SEO report.
// No paid services, no keys, nothing stored.
const { safeFetch, CheckError } = require("./_fetch.js");
const { analyse } = require("./_analyse.js");

// A light limit per visitor. It resets when Vercel starts a fresh copy of the function.
const LIMIT = 20, WINDOW = 10 * 60 * 1000, hits = new Map();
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

async function check(input, opts = {}) {
  const { u, typed } = cleanAddress(input);
  let page;
  try { page = await safeFetch(u.href, opts); }
  catch (e) {
    if (e instanceof CheckError || typed || e.code === "ENOTFOUND") throw e;
    u.protocol = "http:"; page = await safeFetch(u.href, { ...opts, timeout: 6000 }); // no working HTTPS: the report says so
  }
  if (page.status >= 400) {
    throw new CheckError("refused", [401, 403, 405, 406, 429, 503].includes(page.status)
      ? `The website turned our checker away (error ${page.status}), so it can't be scored fairly. Large sites often block automated visitors.`
      : `The page returned error ${page.status}, so there is nothing to score.`);
  }
  if (page.headers["cf-mitigated"]) throw new CheckError("refused", "The website showed our checker a security test instead of the page, so it can't be scored fairly.");
  if (!/html/i.test(page.headers["content-type"] || "") && !/^\s*<(!doctype|html)/i.test(page.text)) throw new CheckError("not_html", "That address is a file, not a web page.");

  const origin = new URL(page.url).origin;
  const small = { ...opts, timeout: 5000, maxBytes: 500000, accept: "text/plain,*/*;q=0.5" };
  const get = (addr) => safeFetch(addr, small).catch(() => null);
  const isPage = (r) => /^\s*<(!doctype html|html)/i.test(r.text);
  const [rob, llm] = await Promise.all([get(origin + "/robots.txt"), get(origin + "/llms.txt")]);
  const robots = !rob || rob.status >= 500 || rob.status === 429 ? { state: "unknown" } : rob.status === 200 && !isPage(rob) ? { state: "found", text: rob.text } : { state: "none" };
  const listed = robots.state === "found" ? (/^\s*sitemap\s*:\s*(\S+)/im.exec(robots.text) || [])[1] : null;
  let sm = null;
  try { sm = await get(new URL(listed || "/sitemap.xml", origin).href); } catch {}
  const sitemap = !!sm && sm.status === 200 && (/<(urlset|sitemapindex)\b/i.test(sm.text) || /\.gz(\?|$)/i.test(sm.url) || (!!listed && !isPage(sm)));
  return analyse({ url: page.url, html: page.text, headers: page.headers, robots, sitemap, llms: !!llm && llm.status === 200 && !isPage(llm) && llm.text.trim().length > 20, ms: page.ms, bytes: page.bytes, truncated: page.truncated });
}

module.exports = async (req, res) => {
  const send = (status, body, cache) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", cache || "no-store");
    res.setHeader("X-Robots-Tag", "noindex");
    res.end(JSON.stringify(body));
  };
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return send(405, { error: "Use GET." }); }
  const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "local").split(",")[0].trim();
  if (tooMany(ip)) return send(429, { error: "That's a lot of checks. Please wait ten minutes and try again." });
  try {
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
module.exports.config = { maxDuration: 30 };
