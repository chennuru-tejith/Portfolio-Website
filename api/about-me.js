// POST /api/about-me { name, role, org, city, url, others } : opens one page the visitor says is theirs and reports
// only whether the facts THEY typed appear on it. It never searches for people and never returns text from the page.
// Nothing is stored or logged.
const { CheckError, safeFetch } = require("./_fetch.js");
const { parse, parseRobots, robotsAllows, countWords } = require("./_analyse.js");
const { cleanAddress, shared } = require("./geo-check.js");

const SIGN_IN = /(^|\.)(linkedin|facebook|instagram|x|twitter|threads|tiktok|snapchat|whatsapp)\.(com|net)$/i; // these show automated visitors a sign-in page
const AI = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Googlebot", "Bingbot"];
const SMALL = new Set(["of", "the", "and", "at", "in", "for", "a", "an", "to", "on", "with"]);

const norm = (s) => String(s || "").normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/['\u2019]/g, "").replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\b(\p{L}) (?=\p{L}\b)/gu, "$1"); // "O.P. Jindal" and "OP Jindal" are the same
// yes: the exact words together. partly: every main word is there, but not together. no: neither
function present(text, value) {
  const v = norm(value); if (!v) return null;
  const t = ` ${norm(text)} `; if (t.includes(` ${v} `)) return "yes";
  const words = v.split(" ").filter((w) => !SMALL.has(w));
  return words.length > 1 && words.every((w) => t.includes(` ${w} `)) ? "partly" : "no";
}
const hostOf = (u) => { try { return new URL(/^https?:/i.test(u) ? u : "https://" + u).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } };

async function read(b, opts = {}) {
  const facts = {}; for (const k of ["name", "role", "org", "city"]) facts[k] = String(b[k] || "").trim().slice(0, 120);
  if (facts.name.length < 2) throw new CheckError("bad_url", "Enter your name first.");
  const { u, typed } = cleanAddress(b.url);
  if (SIGN_IN.test(u.hostname)) throw new CheckError("signin", "This site shows visitors a sign-in page, so look at it yourself and mark it below.");
  const page = await shared.open(u, typed, opts);
  if (page.status === 404 || page.status === 410) throw new CheckError("gone", "That page doesn't exist any more. If you link to it anywhere, fix the link.");
  if (page.status >= 400 || page.headers["cf-mitigated"] || shared.isStandIn(page.text)) throw new CheckError("refused", "The site turned the checker away, so look at it yourself and mark it below.");
  if (!/html/i.test(page.headers["content-type"] || "") && !/^\s*<(!doctype|html)/i.test(page.text)) throw new CheckError("not_html", "That address is a file, not a web page.");
  if (SIGN_IN.test(new URL(page.url).hostname)) throw new CheckError("signin", "This address leads to a site that needs a sign-in, so look at it yourself and mark it below.");
  const at = new URL(page.url), rob = await safeFetch(at.origin + "/robots.txt", { ...opts, timeout: 5000, maxBytes: 500000, accept: "text/plain,*/*;q=0.5" }).catch(() => null);
  const rules = rob && rob.status === 200 && !/^\s*<(!doctype html|html)/i.test(rob.text) ? rob.text : null;
  if (rules && /^\s*user-agent\s*:\s*geocheck\b/im.test(rules) && !robotsAllows(parseRobots(rules), "GEOCheck", at.pathname)) throw new CheckError("refused", "The site's owner has asked this checker not to read it. Look at the page yourself and mark it below.");
  const p = parse(page.text), text = [p.title, ...p.metas.map((m) => m.content || ""), p.text, ...p.jsonld].join(" \n ");
  const links = new Set(p.anchors.map((a) => { try { return new URL(a.href, page.url).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; } }));
  const here = hostOf(page.url), others = [...new Set((Array.isArray(b.others) ? b.others : []).slice(0, 6).map((x) => hostOf(String(x))).filter((h) => h && h !== here))];
  const found = {}; for (const k of Object.keys(facts)) found[k] = present(text, facts[k]);
  const r = rules && parseRobots(rules);
  return { host: here, url: page.url, found, readable: countWords(p.text) >= 30, person: p.jsonld.some((j) => /"@type"\s*:\s*(\[[^\]]*)?"(https?:\/\/schema\.org\/)?Person"/.test(j)), aiBlocked: !!r && AI.some((a) => !robotsAllows(r, a, at.pathname)), linked: others.filter((h) => links.has(h)).length, others: others.length };
}

module.exports = async (req, res) => {
  const send = (status, body) => { res.statusCode = status; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Robots-Tag", "noindex"); res.end(JSON.stringify(body)); };
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return send(405, { error: "Use POST." }); }
  const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "local").split(",")[0].trim();
  if (shared.tooMany(ip)) return send(429, { error: "That's a lot of checks. Please wait ten minutes and try again.", code: "busy" });
  try { send(200, await read((await shared.readBody(req)) || {})); }
  catch (e) {
    if (e instanceof CheckError) return send(e.code === "bad_url" || e.code === "private" ? 400 : 422, { error: e.message, code: e.code });
    send(422, { error: shared.NETWORK[e.code] || "The page couldn't be read. Try again in a moment.", code: "network" });
  }
};
module.exports.read = read;
module.exports.present = present;
module.exports.config = { maxDuration: 30 };
