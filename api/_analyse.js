// Checks one page two ways:
//   GEO: the GEO Content Evaluation Rubric (GEO-CER) from the paper "There Is No Page One", Table 9.
//        Access is a gate. Items graded O, C or D score 0, 1 or 2. Items graded S are listed, never scored.
//   SEO: a separate set of basics that is not part of the paper. The two scores are never added together.
// Pure function: everything it needs is passed in, so it can be tested without the internet.
// A script can't judge meaning, so each automatic score rests on a stand-in, written out in "how".

// ---------- reading HTML ----------
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW = new Set(["script", "style", "textarea", "title", "template"]);
const BLOCK = new Set(["p", "div", "section", "article", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "br", "tr", "td", "th", "table", "header", "footer", "main", "nav", "blockquote", "dt", "dd", "summary", "figcaption", "button", "option", "label"]);
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ldquo: "\u201c", rdquo: "\u201d", lsquo: "\u2018", rsquo: "\u2019", ndash: "\u2013", mdash: "\u2014", hellip: "\u2026", copy: "\u00a9", middot: "\u00b7", pound: "\u00a3", euro: "\u20ac", percnt: "%" };
const decode = (s) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e) => {
  if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? m;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "";
});
const tidy = (s) => decode(s).replace(/\s+/g, " ").trim();
const isSpace = (c) => c === " " || c === "\n" || c === "\t" || c === "\r" || c === "\f" || c === "/";

function readTag(html, i) { // i points just after "<name"; returns the attributes and where the tag ends
  const attrs = {}; const n = html.length;
  while (i < n) {
    while (i < n && isSpace(html[i])) i++;
    if (i >= n) break;
    if (html[i] === ">") return { attrs, end: i + 1 };
    let s = i;
    while (i < n && !isSpace(html[i]) && html[i] !== "=" && html[i] !== ">") i++;
    if (i === s) { i++; continue; }
    const name = html.slice(s, i).toLowerCase();
    while (i < n && isSpace(html[i]) && html[i] !== "/") i++;
    let value = "";
    if (html[i] === "=") {
      i++;
      while (i < n && isSpace(html[i]) && html[i] !== "/") i++;
      const q = html[i];
      if (q === '"' || q === "'") { const e = html.indexOf(q, i + 1); value = html.slice(i + 1, e < 0 ? n : e); i = e < 0 ? n : e + 1; }
      else { s = i; while (i < n && html[i] !== ">" && !/\s/.test(html[i])) i++; value = html.slice(s, i); }
    }
    if (!(name in attrs)) attrs[name] = decode(value);
  }
  return { attrs, end: n };
}

function parse(html) {
  const page = { title: "", lang: "", metas: [], links: [], anchors: [], images: [], headings: [], jsonld: [], paragraphs: [], times: [], quotes: 0, scripts: 0, text: "" };
  const lower = html.toLowerCase();
  const text = []; const open = [];
  const frames = []; let divs = 0;
  let frame = 0; // inside a menu, page header or footer: links and headings there say little about the content
  let i = 0; const n = html.length;
  const main = [];
  const add = (t) => { if (!t) return; text.push(t); if (!frame) main.push(t); for (const o of open) o.buf.push(t); };
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt < 0) { add(html.slice(i)); break; }
    if (lt > i) add(html.slice(i, lt));
    if (html.startsWith("<!--", lt)) { const e = html.indexOf("-->", lt + 4); if (e < 0) break; i = e + 3; continue; }
    const m = /^<(\/?)([a-z][a-z0-9-]*)/i.exec(html.slice(lt, lt + 40));
    if (!m) { if (html[lt + 1] === "!" || html[lt + 1] === "?") { const e = html.indexOf(">", lt); if (e < 0) break; i = e + 1; } else { add("<"); i = lt + 1; } continue; }
    const name = m[2].toLowerCase();
    const { attrs, end } = readTag(html, lt + m[0].length);
    i = end;
    if (BLOCK.has(name)) { add(" "); if (frame) main.push(" "); }
    // An unclosed <nav> ends when the <div> or <header> around it closes, as in a browser
    if (name === "nav" || name === "header" || name === "footer") { if (!m[1]) frames.push({ name, divs }); else { const k = frames.map((f) => f.name).lastIndexOf(name); if (k >= 0) frames.length = k; } }
    else if (name === "div") { if (!m[1]) divs++; else if (divs) { divs--; while (frames.length && frames[frames.length - 1].divs > divs) frames.pop(); } }
    else if (name === "main" && !m[1]) frames.length = 0;
    frame = frames.length;
    if (m[1]) {
      for (let k = open.length - 1; k >= 0; k--) if (open[k].name === name) { const [o] = open.splice(k, 1); o.done(tidy(o.buf.join(""))); break; }
      continue;
    }
    if (RAW.has(name)) {
      const e = lower.indexOf(`</${name}`, end);
      const inner = html.slice(end, e < 0 ? n : e);
      if (name === "title" && !page.title && !open.some((o) => o.name === "svg")) page.title = tidy(inner);
      if (name === "script") { if (/ld\+json/i.test(attrs.type || "")) page.jsonld.push(inner); else page.scripts++; }
      if (e < 0) break;
      const close = html.indexOf(">", e); if (close < 0) break;
      i = close + 1; continue;
    }
    const capture = (done) => { if (open.length < 60) open.push({ name, buf: [], done }); };
    if (name === "html") page.lang = attrs.lang || attrs["xml:lang"] || "";
    else if (name === "meta") page.metas.push(attrs);
    else if (name === "link") page.links.push(attrs);
    else if (name === "img") page.images.push(attrs);
    else if (name === "svg") capture(() => {});
    else if (name === "a" && attrs.href) { const a = { href: attrs.href, rel: attrs.rel || "", text: "", frame: frame > 0 }; page.anchors.push(a); const inside = open.some((o) => /^h[1-6]$/.test(o.name)) && page.headings[page.headings.length - 1]; if (inside && !inside.href) inside.href = attrs.href; capture((t) => { a.text = t; }); if (open.length) open[open.length - 1].href = attrs.href; }
    else if (/^h[1-6]$/.test(name)) { const around = open.find((o) => o.name === "a"); const h = { level: +name[1], text: "", frame: frame > 0, href: around ? around.href : "" }; page.headings.push(h); capture((t) => { h.text = t; }); }
    else if (name === "summary") { const h = { level: 3, text: "" }; page.headings.push(h); capture((t) => { h.text = t; }); }
    else if (name === "p") { for (let k = open.length - 1; k >= 0; k--) if (open[k].name === "p") { const [o] = open.splice(k, 1); o.done(tidy(o.buf.join(""))); } capture((t) => { if (t) page.paragraphs.push(t); }); }
    else if (name === "blockquote" || name === "q") page.quotes++;
    else if (name === "time") { if (attrs.datetime) page.times.push(attrs.datetime); }
    else if (VOID.has(name)) continue;
  }
  page.text = tidy(text.join("")); page.main = tidy(main.join("")); // main leaves out menus, page headers and footers
  return page;
}

const countWords = (t) => {
  const cjk = (t.match(/[\u3040-\u30ff\u3400-\u9fff]/g) || []).length;
  const rest = (t.replace(/[\u3040-\u30ff\u3400-\u9fff]/g, " ").match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'\u2019.,-]*/gu) || []).length;
  return rest + Math.round(cjk / 2);
};

// ---------- structured data ----------
function readSchema(blocks) {
  const nodes = []; let broken = 0;
  const walk = (x, depth) => {
    if (depth > 12 || nodes.length > 2000 || !x || typeof x !== "object") return;
    if (Array.isArray(x)) return x.forEach((y) => walk(y, depth + 1));
    if (x["@type"]) nodes.push(x);
    for (const k of Object.keys(x)) walk(x[k], depth + 1);
  };
  for (const b of blocks) {
    const clean = b.replace(/^\s*(?:<!--|\/\/<!\[CDATA\[|<!\[CDATA\[)/, "").replace(/(?:-->|\/\/\]\]>|\]\]>)\s*$/, "").trim().replace(/;$/, "");
    try { walk(JSON.parse(clean), 0); } catch { try { walk(JSON.parse(clean.replace(/[\u0000-\u001f]+/g, " ")), 0); } catch { broken++; } } // line breaks inside strings are a common slip
  }
  const typesOf = (x) => [].concat(x["@type"]).filter((t) => typeof t === "string").map((t) => t.replace(/^https?:\/\/schema\.org\//, ""));
  return { nodes, broken, typesOf, types: [...new Set(nodes.flatMap(typesOf))] };
}

// ---------- robots.txt ----------
function parseRobots(txt) {
  const groups = []; const sitemaps = []; let cur = null, inRules = false;
  for (const raw of String(txt || "").split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*/, "").trim(); const k = line.indexOf(":"); if (k < 0) continue;
    const key = line.slice(0, k).trim().toLowerCase(), val = line.slice(k + 1).trim();
    if (key === "user-agent") { if (!cur || inRules) { cur = { agents: [], rules: [] }; groups.push(cur); inRules = false; } cur.agents.push(/^\*(\s|$)/.test(val) ? "*" : (/^[a-z_-]+/i.exec(val) || [""])[0].toLowerCase()); } // "GPTBot/1.0" means GPTBot, as Google reads it
    else if (key === "allow" || key === "disallow") { if (cur) { inRules = true; if (val) cur.rules.push({ allow: key === "allow", path: val }); } }
    else if (key === "sitemap" && val) sitemaps.push(val);
  }
  return { groups, sitemaps };
}
function pathMatches(rule, path) { // "*" and a final "$", as in RFC 9309, without building a regex from outside input
  const anchored = rule.endsWith("$"); const parts = (anchored ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(parts[0])) return false;
  let pos = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    if (anchored && i === parts.length - 1) { const at = path.length - parts[i].length; return at >= pos && path.endsWith(parts[i]); }
    const at = path.indexOf(parts[i], pos); if (at < 0) return false; pos = at + parts[i].length;
  }
  return !anchored || pos === path.length;
}
function robotsAllows(robots, agent, path) {
  const a = agent.toLowerCase();
  let g = robots.groups.filter((x) => x.agents.includes(a));
  if (!g.length) g = robots.groups.filter((x) => x.agents.includes("*"));
  let best = null;
  for (const r of g.flatMap((x) => x.rules)) if (pathMatches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  return !best || best.allow;
}

const BOTS = [
  { name: "OAI-SearchBot", who: "ChatGPT search", use: "answers" },
  { name: "ChatGPT-User", who: "ChatGPT, when a user asks", use: "answers" },
  { name: "PerplexityBot", who: "Perplexity", use: "answers" },
  { name: "Claude-SearchBot", who: "Claude search", use: "answers" },
  { name: "Claude-User", who: "Claude, when a user asks", use: "answers" },
  { name: "Googlebot", who: "Google Search and AI Overviews", use: "answers" },
  { name: "Bingbot", who: "Bing and Copilot", use: "answers" },
  { name: "GPTBot", who: "OpenAI model training", use: "training" },
  { name: "ClaudeBot", who: "Anthropic model training", use: "training" },
  { name: "Google-Extended", who: "Gemini training and grounding", use: "training" },
];

const SOCIAL = /(^|\.)(facebook|instagram|twitter|x|linkedin|youtube|youtu|tiktok|pinterest|whatsapp|wa|t|threads|snapchat|play\.google|apps\.apple|maps\.google|goo|bit)\.(com|be|me|net|gl|ly)$/i;
const NOT_A_SOURCE = /(^|\.)(onelink\.me|app\.link|goo\.gle|pod\.link|beehiiv\.com|mailchimp\.com|list-manage\.com|typeform\.com|smartsurvey\.co\.uk|surveymonkey\.com|calendly\.com|apps\.apple\.com|itunes\.apple\.com|play\.google\.com|maps\.google\.com|accounts\.google\.com|cookiebot\.com|onetrust\.com)$/i;
const baseDomain = (h) => { const p = h.replace(/^www\./, "").split("."); return p.slice(p.length > 2 && p[p.length - 2].length <= 3 && p[p.length - 1].length === 2 ? -3 : -2).join("."); };
const QUESTION = /\?\s*$|^(how (to|do|does|did|can|is|are|much|many|long|often|should)|what (is|are|does|do|makes?|happens)|why|when (is|are|do|does|should)|which|where (is|are|do|to|can)|who (is|are)|can|does|do|is|are|should)\s.*[^.!:]$/i;
const POLITE = /\b(page|article|information|content|answer) (useful|helpful)|was this|did (this|you find)|need (more )?help|have (a |any )?(question|feedback)|cookie|looking for something|can.t find|ready to|still have/i; // asked of the visitor, not by them
const STOP = new Set("about above after again also because been before being below between both could does doing down during each from further have having here into just more most need only other over same should some such than that their them then there these they this those through under until very were what when where which while with would will your yours".split(" "));
const plural = (n, one, many = one + "s") => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "\u2026" : s);

function analyse({ url, html, headers = {}, robots, sitemap, llms, ms = 0, bytes = 0, truncated = false, pasted = false, now = new Date() }) {
  const p = parse(html);
  const u = new URL(url); const site = baseDomain(u.hostname); const home = u.origin;
  const meta = (k) => { const m = p.metas.find((x) => (x.name || x.property || x.itemprop || "").toLowerCase() === k); return m ? (m.content || "").trim() : ""; };
  const words = countWords(p.main);
  const schema = readSchema(p.jsonld);
  const rb = parseRobots(robots.state === "found" ? robots.text : "");
  const path = u.pathname + u.search;
  const bots = BOTS.map((b) => ({ ...b, allowed: robots.state === "unknown" ? null : robotsAllows(rb, b.name, path) }));
  const links = p.anchors.map((a) => { try { return { ...a, u: new URL(a.href, url) }; } catch { return null; } }).filter((a) => a && /^https?:$/.test(a.u.protocol));
  const internal = new Set(links.filter((a) => baseDomain(a.u.hostname) === site && a.u.pathname !== u.pathname).map((a) => a.u.origin + a.u.pathname));
  const label = (h) => baseDomain(h).split(".")[0]; // drreddys.com and drreddys.au are the same organisation
  const outside = new Set(links.filter((a) => !a.frame && label(a.u.hostname) !== label(u.hostname) && !NOT_A_SOURCE.test(a.u.hostname) && !SOCIAL.test(a.u.hostname.replace(/^www\./, ""))).map((a) => baseDomain(a.u.hostname)));
  const brand = meta("og:site_name") || p.title.split(/\s[|\u2013\u2014\u00b7-]\s|:\s/)[0] || site;
  const robotsMeta = `${p.metas.filter((m) => /^(robots|googlebot)$/i.test(m.name || "")).map((m) => m.content || "").join(",")},${headers["x-robots-tag"] || ""}`.toLowerCase();

  const checks = [];
  // SEO checks. score: 1 = in place, 0.5 = partly there, 0 = missing
  const seo = (group, id, weight, name, why, [score, found, fix = "", code = ""]) =>
    checks.push({ group, id, weight, name, why, status: score >= 1 ? "pass" : score > 0 ? "partial" : "fail", points: Math.round(weight * score * 10) / 10, found, fix: score >= 1 ? "" : fix, code: score >= 1 ? "" : code });

  // ---------- GEO-CER layer A: access (a gate, not a score) ----------
  const gate = [], items = [], risks = [], extras = [];
  const answerBots = bots.filter((b) => b.use === "answers"), shut = answerBots.filter((b) => b.allowed === false);
  const access = (id, name, state, found, fix = "", code = "") => gate.push({ id, name, grade: "D", state, found, fix, code });
  if (robots.state === "unknown") access("A1", "AI search crawlers allowed", "check", "robots.txt didn't load properly, so the crawler rules couldn't be read.", "Make sure /robots.txt loads. Some crawlers stay away while it returns an error.");
  else if (shut.length) access("A1", "AI search crawlers allowed", "blocked", `robots.txt blocks ${shut.map((b) => `${b.name} (${b.who})`).join(", ")}.`, "Allow the crawlers that feed AI answers. You can still block the ones that only collect training data.", shut.map((b) => `User-agent: ${b.name}\nAllow: /`).join("\n\n"));
  else access("A1", "AI search crawlers allowed", "open", robots.state === "found" ? `robots.txt lets all ${answerBots.length} answer crawlers read this page.` : "There is no robots.txt, so nothing is blocked.");
  if (words >= 300) access("A2", "Key content readable without JavaScript", "open", `${plural(words, "word")} of main text can be read straight from the HTML, not counting menus and footers.`);
  else if (words >= 100) access("A2", "Key content readable without JavaScript", "check", `Only ${plural(words, "word")} of main text can be read without running scripts, not counting menus and footers. Check that your key facts are among them.`, "Put the main facts in the HTML the server sends.");
  else access("A2", "Key content readable without JavaScript", "blocked", `Only ${plural(words, "word")} can be read without running scripts.`, p.scripts ? "The page is probably built in the browser. Send the main text in the HTML itself, using server rendering or a static build." : "Add real text to the page: what you do, who it's for, and the facts people ask about.");

  // ---------- GEO-CER layers B and C: scored 0, 1 or 2 ----------
  // why: what a low score costs. sure: how far to trust the automatic score.
  const WHY = {
    A1: ["A blocked crawler can't put this page into that tool's answers, however good the content is.", "sure"],
    A2: ["Many AI crawlers don't run scripts, so they would see an almost empty page.", "sure"],
    B1: ["If your name or description differs from place to place, an AI tool can repeat an old or wrong version of you.", "fair"],
    B2: ["Answers draw on different kinds of sites in each field. If you're missing or wrong there, your own page may not be enough.", "you"],
    B3: ["AI search leans on what others say about a business, more than on its own pages.", "you"],
    C1: ["The pages AI tools show are mostly how-to and comparison pages that match the question asked.", "fair"],
    C2: ["A tool may lift only one passage. If the main point comes late or depends on the text around it, it can be missed.", "rough"],
    C3: ["AI answers often change small details such as figures. A plain, single statement is harder to get wrong.", "fair"],
    C4: ["Most dated pages that AI tools cited had been published or updated within a year.", "sure"],
    C5: ["In controlled tests, adding these made sources more visible in AI answers.", "fair"],
  };
  for (const x of gate) [x.why, x.sure] = WHY[x.id];
  const item = (id, name, grade, how, score, found, fix = "", code = "") => items.push({ id, name, grade, how, why: WHY[id][0], sure: WHY[id][1], auto: true, score, found, fix: score === 2 ? "" : fix, code: score === 2 ? "" : code });
  const manual = (id, name, grade, how, found) => items.push({ id, name, grade, how, why: WHY[id][0], sure: WHY[id][1], auto: false, score: null, found, fix: "", code: "" });

  const ENTITY = /^(Organization|Person|Corporation|LocalBusiness|Product|SoftwareApplication|WebApplication|EducationalOrganization|CollegeOrUniversity|NGO|OnlineStore|OnlineBusiness|Store|Restaurant|Hotel|LodgingBusiness|FinancialService|BankOrCreditUnion|Brand|ProfessionalService|NewsMediaOrganization|GovernmentOrganization)$/;
  const entities = schema.nodes.filter((x) => schema.typesOf(x).some((t) => ENTITY.test(t)));
  const norm = (x) => String(x || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const declared = [meta("og:site_name"), ...entities.map((x) => (typeof x.name === "string" ? x.name : ""))].map(norm).filter((x) => x.length > 1);
  const visible = norm([p.title, ...p.headings.filter((h) => h.level === 1).map((h) => h.text)].join(" "));
  const body = " " + norm(p.text) + " ", named = declared.some((x) => visible.includes(x) || body.includes(" " + x + " "));
  const profiles = entities.some((x) => [].concat(x.sameAs || []).filter(Boolean).length) || links.some((a) => SOCIAL.test(a.u.hostname.replace(/^www\./, "")));
  const b1 = [declared.length > 0, named, profiles].filter(Boolean).length;
  item("B1", "Name, category and claims consistent everywhere", "O", "Checks that the page declares its name in its metadata, uses the same name in the text people read, and links to its official profiles. It can't compare the claims on other sites.",
    b1 === 3 ? 2 : b1 ? 1 : 0,
    b1 === 3 ? "The declared name matches the one shown, and official profiles are linked. Check that those profiles say the same thing." : `Missing: ${[!declared.length && "a name declared in the page's metadata", declared.length && !named && "that same name in the text people read", !profiles && "links to official profiles"].filter(Boolean).join(", ")}.`,
    "Use one name and one description on this site and on every profile, and link the profiles from here.",
    `<script type="application/ld+json">\n${JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: clip(brand, 60), url: home + "/", description: "One sentence on what you do and for whom.", sameAs: ["https://www.linkedin.com/company/your-page"] }, null, 2).replace(/</g, "\\u003c")}\n</script>`);
  manual("B2", "Accurate presence on the platforms answers draw from", "O", "Needs a person. Look at your listings outside this site.", "In finance, compare your claims with what regulators publish. In travel, check your booking and review listings. In other fields, check the review and testing sites that answers show.");
  manual("B3", "Earned third-party coverage", "C", "Needs a person. Look for press, reviews or independent tests that name you.", "Count coverage you didn't write or pay for.");

  const HOWTO = /\b(how to|vs\.?|versus|compar(?:e|ed|ing|ison)|differences? between|guide to|step[- ]by[- ]step)\b|^(the )?(\d+ )?best\b|^(these are |here are )?(the )?(top )?\d+ .*\b(tips|ways|steps|ideas|examples|mistakes|best|coolest|things to)\b/i;
  // A heading that links to another page is a teaser for that page, not something this page answers
  const elsewhere = (h) => { if (!h.href) return false; try { const x = new URL(h.href, url); return x.origin + x.pathname !== u.origin + u.pathname; } catch { return false; } };
  const asks = p.headings.filter((h) => !h.frame && h.level > 1 && !POLITE.test(h.text) && !elsewhere(h)), qs = asks.filter((h) => QUESTION.test(h.text) && countWords(h.text) > 2), how2 = asks.filter((h) => HOWTO.test(h.text));
  const topic = (p.headings.find((h) => h.level === 1 && h.text && !h.frame) || { text: p.title }).text || p.title, topical = [topic, p.title].find((t) => (QUESTION.test(t) || HOWTO.test(t)) && countWords(t) > 2);
  const faq = schema.types.includes("FAQPage") || schema.types.includes("QAPage");
  item("C1", "Directly answers the question a prompt asks", "O", "Looks for a title, or section headings, written as a question, a how-to or a comparison, and for question-and-answer markup. Headings that link to other articles don't count.",
    qs.length >= 2 || faq || topical ? 2 : qs.length || how2.length ? 1 : 0,
    topical ? `The page is built around one question or task: \u201c${clip(topical, 80)}\u201d.` : faq && qs.length < 2 ? "The page has question-and-answer markup." : qs.length ? `${plural(qs.length, "section heading")} written as a question, such as \u201c${clip(qs[0].text, 80)}\u201d.` : how2.length ? `One how-to or comparison heading: \u201c${clip(how2[0].text, 80)}\u201d.` : "Neither the title nor the section headings are written as a question, how-to or comparison.",
    "Use the exact questions your customers ask as headings, and answer each one in the first sentence below it.");
  const start = [meta("description"), ...p.paragraphs.slice(0, 6)].join(" \n ").slice(0, 2500);
  const tokens = [brand, site.split(".")[0]].map((x) => x.toLowerCase().trim()).filter((x) => x.length > 1);
  const defines = start.split(/(?<=[.!?])\s|\n/).some((x) => { const l = x.toLowerCase(); return tokens.some((t) => { const at = l.indexOf(t); return at >= 0 && /^[^.]{0,60}?\b(is|are|was|helps?|makes?|provides?|offers?|builds?|sells?|gives?|lets?|brings?|connects?)\b/.test(l.slice(at + t.length)); }); });
  // Does an opening sentence share the main words of the title? Then the point is made early and stands alone.
  const stem = (w) => w.slice(0, 5), keyWords = (t) => [...new Set((t.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).filter((w) => !STOP.has(w)).map(stem))];
  const core = p.title.split(/\s[|\u2013\u2014\u00b7-]\s/).reduce((a, b) => (b.length > a.length ? b : a), ""), aims = [keyWords(core), keyWords(topic)].filter((x) => x.length);
  const openers = [meta("description"), ...p.paragraphs.filter((x) => countWords(x) >= 8 && !/cookie|subscribe|sign up|newsletter|javascript|browser|tailored for/i.test(x)).slice(0, 2)].filter((x) => countWords(x) >= 8);
  const early = openers.find((x) => { const has = new Set(keyWords(x.slice(0, 400))); return aims.some((k) => { const hit = k.filter((w) => has.has(w)).length; return hit >= Math.min(2, k.length) && hit / k.length >= 0.3; }); });
  const firstLong = openers.some((x) => countWords(x) >= 12);
  item("C2", "Main claim early and clear on its own", "C", "Looks at the description and first two real paragraphs. Full marks need a sentence that says what the subject is, or that covers the main words of the title.",
    defines || early ? 2 : firstLong ? 1 : 0,
    defines ? "The opening says what the subject is or does." : early ? `The opening makes the point of the title: \u201c${clip(early, 110)}\u201d` : firstLong ? "There is an opening paragraph, but it doesn't make the point the title promises." : "The page doesn't open with a full sentence about its subject.",
    `Open with one sentence that still makes sense when quoted alone, for example: \u201c${clip(brand, 50)} is a [what it is] that helps [who] to [do what].\u201d`);
  const stats = (p.text.match(/(?:[$\u20ac\u00a3\u20b9]\s?\d[\d,.]{0,15}(?:\s?(?:million|billion|crore|lakh|cr|bn|m|k)\b)?)|\b\d[\d,.]{0,15}\s?(?:%|\+|x\b|percent|per cent|million|billion|crore|lakh|cr\b|bn\b|k\b|years?|months?|weeks?|days?|hours?|minutes?|countries|cities|customers|users|people|members|students|companies|kg|km|gb|mb)|\b\d{1,3}(?:,\d{2,3}){1,5}\b/gi) || []);
  const shown = [...new Set(stats.map((x) => x.trim()))].slice(0, 3).join(", ");
  item("C3", "Figures stated plainly and in one place", "O", "Counts figures that come with a unit, currency or percentage. It can't tell whether the same figure is given differently elsewhere.",
    stats.length >= 5 ? 2 : stats.length ? 1 : 0,
    stats.length ? `${plural(stats.length, "figure")} with a clear unit, such as ${shown}.` : "No figures with a clear unit were found.",
    "Give each key figure once, in a full sentence, with its unit and date. AI answers often change figures, so leave no room for guessing.");
  const when = (d) => { const t = typeof d === "string" ? Date.parse(d) : NaN; return t > 0 && t <= +now + 864e5 ? t : 0; };
  const numeric = (d) => { // 11/18/26 is American order, 18/11/26 is not. If both fit, take the one that isn't in the future.
    const m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})$/.exec(d); if (!m) return 0;
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3], at = (mo, da) => (mo >= 1 && mo <= 12 && da >= 1 && da <= 31 ? when(new Date(Date.UTC(y, mo - 1, da)).toISOString()) : 0);
    return at(+m[1], +m[2]) || at(+m[2], +m[1]);
  };
  const written = [...p.text.matchAll(/\b(?:updated|published|reviewed|posted|modified|edited)\b[^.\d]{0,20}?\b(\d{1,2}\s+[A-Z][a-z]{2,8}\s+20\d\d|[A-Z][a-z]{2,8}\s+\d{1,2},?\s+20\d\d|[A-Z][a-z]{2,8}\s+20\d\d|20\d\d-\d\d-\d\d|\d{1,2}[/.]\d{1,2}[/.](?:20)?\d\d\b)/gi)].slice(0, 50).map((m) => numeric(m[1]) || when(/^[A-Za-z]+\s+20/.test(m[1]) ? "1 " + m[1] : m[1]));
  const seen = Math.max(0, ...written, ...p.times.map(when)), hidden = Math.max(0, ...schema.nodes.flatMap((x) => [x.dateModified, x.datePublished]).map(when), ...["article:modified_time", "article:published_time", "og:updated_time", "parsely-pub-date", "date", "dc.date", "dc.date.issued", "dcterms.modified", "last-modified", "datemodified", "datepublished"].map((k) => when(meta(k))));
  const latest = seen || hidden, months = Math.floor((+now - latest) / 2629800000);
  item("C4", "Visible date within twelve months", "O", "Looks for a date readers can see. A date that is only in the page's metadata counts as partly present.",
    seen && months < 12 ? 2 : latest ? 1 : 0,
    !latest ? "No publication or update date was found." : `${seen ? "Shows" : "Has only a hidden date, "}${seen ? " a date: " : ""}${new Date(latest).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}${months >= 12 ? `, ${plural(months, "month")} ago` : ""}.`,
    latest && !seen ? "Show the date on the page as well." : latest ? "Review the content, then show the new date. Don't change the date without changing the page." : "Show when the page was last updated.",
    `<time datetime="${now.toISOString().slice(0, 10)}">Updated ${now.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</time>`);
  const said = [...(p.text.match(/\u201c[^\u201d]{30,400}\u201d/g) || []), ...(p.text.match(/(?<=[\s(])"(?=\S)[^"]{30,400}"(?=[\s.,;:)[]|$)/g) || [])].filter((x) => countWords(x) >= 8); // shorter ones are mostly titles
  const quoted = p.quotes + said.length;
  const kinds = [quoted > 0, stats.length >= 3, outside.size >= 2], lacks = ["quotations", "statistics", "links to outside sources"].filter((_, k) => !kinds[k]);
  item("C5", "Quotations, statistics and traceable sources", "C", "Looks for all three: at least one quotation, three figures, and links to two outside sites. Social profiles don't count as sources.",
    lacks.length === 0 ? 2 : lacks.length < 3 ? 1 : 0,
    lacks.length ? `Not enough: ${lacks.join(", ")}.${outside.size ? ` Links to ${[...outside].slice(0, 3).join(", ")}.` : ""}` : `Has ${plural(quoted, "quotation")}, ${plural(stats.length, "figure")} and links to ${plural(outside.size, "outside site")}.`,
    `Add ${lacks.length > 1 ? lacks.slice(0, -1).join(", ") + " and " + lacks[lacks.length - 1] : lacks[0] || ""}. Link each claim to where it came from, and never invent a quotation.`);

  // ---------- GEO-CER: what the tools say they want, and layer D (listed, never scored) ----------
  const authored = !!(["author", "article:author", "parsely-author", "dc.creator", "dcterms.creator", "byl", "sailthru.author"].some(meta) || p.links.some((l) => /author/i.test(l.rel || "")) || p.anchors.some((a) => /\bauthor\b/i.test(a.rel)) || schema.nodes.some((x) => x.author) || /\b(?:[Ww]ritten |[Rr]eviewed )?[Bb]y:?\s+\p{Lu}[\p{L}'\u2019-]+\s+\p{Lu}[\p{L}'\u2019-]+/u.test(p.text.slice(0, 20000)));
  const people = schema.nodes.filter((x) => schema.typesOf(x).includes("Person")), credentials = people.some((x) => x.jobTitle || x.hasCredential || x.alumniOf || x.sameAs);
  const risk = (id, name, grade, flag, found) => risks.push({ id, name, grade, flag, found });
  risk("B4", "Named experts with checkable credentials", "S", credentials ? "present" : "absent", credentials ? "Structured data names a person with credentials or profiles." : "No named person with credentials was found in the structured data.");
  const own = /\b(our (?:own )?(?:survey|study|research|data|analysis|benchmark)|we (?:surveyed|analy[sz]ed|measured|tested|interviewed)|I (?:surveyed|analy[sz]ed|measured|tested|interviewed))\b/i.exec(p.text);
  risk("C6", "Original data", "S", own ? "present" : "absent", own ? `The text mentions its own data (\u201c${own[0]}\u201d).` : "No mention of the site's own data was spotted.");
  const mine = new Set(tokens.flatMap((t) => t.split(/\s+/))), tally = new Map(); let long = 0;
  for (const w of p.text.toLowerCase().match(/\p{L}{4,}/gu) || []) if (!STOP.has(w)) { long++; if (!mine.has(w)) tally.set(w, (tally.get(w) || 0) + 1); }
  const top = [...tally].reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0]);
  risk("D1", "Repeating keywords", "C, S", top[1] >= 15 && top[1] / long > 0.05 ? "possible" : "clear", top[1] ? `The most repeated word is \u201c${clip(top[0], 30)}\u201d, used ${plural(top[1], "time")}.` : "There is too little text to tell.");
  const promo = p.text.match(/\b(world[- ]class|best[- ]in[- ]class|industry[- ]leading|market[- ]leading|cutting[- ]edge|game[- ]chang(?:ing|er)|revolutionary|unrival+ed|unmatched|unparalleled|award[- ]winning|number one|state[- ]of[- ]the[- ]art|world's (?:best|leading))\b/gi) || [];
  risk("D2", "Promotional wording", "S", promo.length >= 2 ? "possible" : "clear", promo.length ? `Found ${[...new Set(promo.map((x) => x.toLowerCase()))].slice(0, 4).map((x) => `\u201c${x}\u201d`).join(", ")}.` : "No stock promotional phrases were spotted.");
  risk("D3", "Unsupported claims", "S", stats.length >= 3 && !outside.size ? "possible" : "clear", stats.length >= 3 && !outside.size ? "The page gives figures but links to no outside source." : "No figures without any outside source on the page. Read the claims yourself to be sure.");
  risk("D4", "No named author", "S", authored ? "clear" : "possible", authored ? "The page names its author." : "No author was found in the metadata or a byline.");
  const login = /<input[^>]{0,300}type=["']?password/i.test(html);
  risk("D5", "Key content behind a login or form", "S", login ? "possible" : "clear", login ? "The page has a password field. Check that nothing important sits behind it." : "No login form was found on this page.");

  // ---------- useful to know, but not in the rubric ----------
  const extra = (name, found) => extras.push({ name, found });
  extra("Structured data", schema.nodes.length ? `Found ${clip(schema.types.slice(0, 6).join(", "), 140)}.` : schema.broken ? "There is structured data, but it is broken and can't be read." : "None found. Google says its AI features don't need it, though it helps in ordinary search.");
  extra("llms.txt", llms ? "In place. It's a proposed standard that no major assistant has confirmed relying on." : "Not found. That's fine: no major assistant has confirmed relying on it.");
  const signal = robots.state === "found" ? [...robots.text.matchAll(/^\s*content-signal\s*:\s*([^#\r\n]{1,200})/gim)].map((m) => m[1].trim()).join("; ") : "";
  if (signal) extra("Content signals", `robots.txt states how its content may be used (${clip(signal, 120)}).${/ai-input\s*=\s*no/i.test(signal) ? " It asks AI tools not to use the content in answers, so don\u2019t expect citations while that stands." : ""} This is a request, and AI tools may or may not follow it.`);
  extra("Quoting rules", /nosnippet|max-snippet:\s*0(?!\d)/.test(robotsMeta) ? "The page forbids snippets, which also keeps its text out of Google's AI Overviews. Remove nosnippet or max-snippet:0 to allow it." : "No rule stops search engines from quoting the text.");

  // ---------- SEO ----------
  const noindex = /noindex|\bnone\b/.test(robotsMeta), gBlocked = bots.find((b) => b.name === "Googlebot").allowed === false;
  seo("Index", "indexable", 14, "Search engines may list it", "If this fails, nothing else on the page matters for search.",
    noindex ? [0, "The page asks search engines not to list it (noindex).", "Remove noindex from the robots meta tag or X-Robots-Tag header if you want this page found."] : gBlocked ? [0, "robots.txt blocks Googlebot from this page.", "Allow Googlebot in robots.txt.", "User-agent: Googlebot\nAllow: /"] : [1, "Nothing stops search engines from listing it."]);
  seo("Index", "https", 10, "It uses a secure connection", "Browsers warn visitors away from sites without HTTPS.",
    u.protocol === "https:" ? [1, "The page loads over HTTPS."] : [0, "The page loads over plain HTTP.", "Turn on HTTPS with your host. It's free with most of them."]);
  seo("Index", "sitemap", 8, "It has a sitemap", "A sitemap tells search engines which pages exist.",
    sitemap ? [1, "A sitemap was found."] : [0, "No sitemap was found in robots.txt or at /sitemap.xml.", "Create sitemap.xml and point to it from robots.txt.", `Sitemap: ${home}/sitemap.xml`]);
  const canon = p.links.find((l) => /\bcanonical\b/i.test(l.rel || "") && l.href);
  seo("Index", "canonical", 6, "It names its main address", "A canonical link stops copies of the page from competing with each other.",
    canon ? [1, "A canonical link is set."] : [0, "No canonical link was found.", "Add one to the page's head.", `<link rel="canonical" href="${home}${u.pathname.replace(/"/g, "%22")}">`]);
  const tl = [...p.title].length;
  seo("Page", "title", 12, "The title is a useful length", "It's the headline people see in search results.",
    !tl ? [0, "The page has no title.", "Write a title of 15 to 60 characters: what it is, then your name."] : tl >= 15 && tl <= 60 ? [1, `\u201c${p.title}\u201d (${tl} characters).`] : [0.5, `\u201c${clip(p.title, 90)}\u201d is ${tl} characters, which is ${tl < 15 ? "short" : "long enough to be cut off"}.`, "Aim for 15 to 60 characters, with the most important words first."]);
  const desc = meta("description"), dl = [...desc].length;
  seo("Page", "description", 10, "It has a good description", "Search engines often show it under the title.",
    !dl ? [0, "There is no meta description.", "Write one or two sentences, 70 to 160 characters, saying what the visitor will get.", '<meta name="description" content="…">'] : dl >= 70 && dl <= 160 ? [1, `The description is ${dl} characters.`] : [0.5, `The description is ${dl} characters, which is ${dl < 70 ? "short" : "long enough to be cut off"}.`, "Aim for 70 to 160 characters."]);
  const h1 = p.headings.filter((h) => h.level === 1);
  seo("Page", "h1", 8, "It has one main heading", "The H1 tells readers and search engines what the page is about.",
    h1.length === 1 ? (h1[0].text ? [1, `\u201c${clip(h1[0].text, 90)}\u201d`] : [0.5, "The main heading has no text in it.", "Put words in the H1. If it's a logo, give the image alt text and use a text heading instead."]) : h1.length ? [0.5, `The page has ${h1.length} main headings.`, "Keep one H1 and turn the others into H2s."] : [0, "There is no H1 heading.", "Add one H1 that says what the page is about."]);
  const h2 = p.headings.filter((h) => h.level === 2).length;
  seo("Page", "headings", 4, "Headings break it up", "Subheadings make sections easy to find and to quote.",
    h2 >= 2 ? [1, `${h2} section headings.`] : [h2 ? 0.5 : 0, h2 ? "Only one section heading." : "No section headings (H2) were found.", "Give each section its own H2."]);
  const vp = meta("viewport");
  seo("Page", "mobile", 8, "It's set up for phones", "Google uses the mobile version of a page for ranking.",
    /width\s*=\s*device-width/i.test(vp) ? [1, "The mobile viewport is set."] : [0, "The mobile viewport tag is missing.", "Add this to the page's head.", '<meta name="viewport" content="width=device-width, initial-scale=1">']);
  const alt = p.images.filter((x) => "alt" in x).length, share = p.images.length ? alt / p.images.length : 1;
  seo("Page", "alt", 7, "Images are described", "Alt text serves people using screen readers, and search engines too.",
    !p.images.length ? [1, "There are no images in the HTML to describe."] : share >= 0.9 ? [1, `${alt} of ${plural(p.images.length, "image")} have alt text or are marked as decorative.`] : [share >= 0.5 ? 0.5 : 0, `${plural(p.images.length - alt, "image")} of ${p.images.length} ${p.images.length - alt === 1 ? "has" : "have"} no alt text.`, 'Describe each image in a few words. Use alt="" for purely decorative ones.']);
  seo("Page", "internal", 5, "It links to its own pages", "Internal links help search engines find the rest of the site.",
    internal.size >= 5 ? [1, `Links to ${plural(internal.size, "other page")} on the site.`] : [internal.size ? 0.5 : 0, internal.size ? `Links to only ${plural(internal.size, "other page")} on the site.` : "No links to other pages on the site were found in the HTML.", "Link to your main pages with ordinary links, using words that say where they lead."]);
  const ogt = meta("og:title"), ogi = meta("og:image");
  seo("Page", "share", 5, "Shared links look good", "LinkedIn and WhatsApp use these tags to build the preview card.",
    ogt && ogi ? [1, "A share title and image are set."] : [ogt || ogi ? 0.5 : 0, `Missing: ${[!ogt && "share title", !ogi && "share image"].filter(Boolean).join(" and ")}.`, "Add Open Graph tags to the page's head.", `<meta property="og:title" content="…">\n<meta property="og:image" content="${home}/share.png">`]);
  seo("Page", "lang", 3, "It states its language", "This helps search engines show it to the right readers.",
    p.lang ? [1, `The language is set to \u201c${clip(p.lang, 20)}\u201d.`] : [0, "The page doesn't say which language it's in.", "Set it on the html tag.", '<html lang="en">']);

  const notes = [];
  let score = Math.round(checks.reduce((t, c) => t + c.points, 0));
  if ((noindex || gBlocked) && score > 30) { score = 30; notes.push("The SEO score is capped at 30 because search engines are told not to list this page."); }
  if (pasted) notes.push("This report is based on the page source you pasted. The live page may differ, and response headers couldn't be checked.");
  if (truncated) notes.push("This page is very large, so only the first part was read.");
  const auto = items.filter((x) => x.auto);
  return {
    url, host: u.hostname.replace(/^www\./, ""), title: clip(p.title, 160), checkedAt: now.toISOString(),
    access: gate.some((x) => x.state === "blocked") ? "blocked" : gate.some((x) => x.state === "check") ? "check" : "open",
    readiness: { score: auto.reduce((t, x) => t + x.score, 0), max: auto.length * 2 }, seo: score,
    facts: { words, ms, kb: Math.round(bytes / 1024), schemaTypes: schema.types.slice(0, 20) },
    gate, items, risks, extras, bots, checks, notes,
  };
}

module.exports = { analyse, parse, parseRobots, robotsAllows, countWords };
