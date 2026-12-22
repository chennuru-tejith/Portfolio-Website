// Scores one page for GEO (being cited by AI assistants) and SEO (being found in search).
// Pure function: everything it needs is passed in, so it can be tested without the internet.
// The weights are a judgement call, not a measurement. Change them here and on geo-check.html together.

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
  let i = 0; const n = html.length;
  const add = (t) => { if (!t) return; text.push(t); for (const o of open) o.buf.push(t); };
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
    if (BLOCK.has(name)) add(" ");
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
    else if (name === "a" && attrs.href) { const a = { href: attrs.href, rel: attrs.rel || "", text: "" }; page.anchors.push(a); capture((t) => { a.text = t; }); }
    else if (/^h[1-6]$/.test(name)) { const h = { level: +name[1], text: "" }; page.headings.push(h); capture((t) => { h.text = t; }); }
    else if (name === "summary") { const h = { level: 3, text: "" }; page.headings.push(h); capture((t) => { h.text = t; }); }
    else if (name === "p") { for (let k = open.length - 1; k >= 0; k--) if (open[k].name === "p") { const [o] = open.splice(k, 1); o.done(tidy(o.buf.join(""))); } capture((t) => { if (t) page.paragraphs.push(t); }); }
    else if (name === "blockquote" || name === "q") page.quotes++;
    else if (name === "time") { if (attrs.datetime) page.times.push(attrs.datetime); }
    else if (VOID.has(name)) continue;
  }
  page.text = tidy(text.join(""));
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
  for (const b of blocks) { try { walk(JSON.parse(b.trim()), 0); } catch { broken++; } }
  const typesOf = (x) => [].concat(x["@type"]).filter((t) => typeof t === "string").map((t) => t.replace(/^https?:\/\/schema\.org\//, ""));
  return { nodes, broken, typesOf, types: [...new Set(nodes.flatMap(typesOf))] };
}

// ---------- robots.txt ----------
function parseRobots(txt) {
  const groups = []; const sitemaps = []; let cur = null, inRules = false;
  for (const raw of String(txt || "").split(/\r\n|\r|\n/)) {
    const line = raw.replace(/#.*/, "").trim(); const k = line.indexOf(":"); if (k < 0) continue;
    const key = line.slice(0, k).trim().toLowerCase(), val = line.slice(k + 1).trim();
    if (key === "user-agent") { if (!cur || inRules) { cur = { agents: [], rules: [] }; groups.push(cur); inRules = false; } cur.agents.push(val.toLowerCase()); }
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
  { name: "Googlebot", who: "Google Search and AI Overviews", use: "answers" },
  { name: "Bingbot", who: "Bing and Copilot", use: "answers" },
  { name: "GPTBot", who: "OpenAI model training", use: "training" },
  { name: "ClaudeBot", who: "Anthropic model training", use: "training" },
  { name: "Google-Extended", who: "Gemini training and grounding", use: "training" },
];

const SOCIAL = /(^|\.)(facebook|instagram|twitter|x|linkedin|youtube|youtu|tiktok|pinterest|whatsapp|wa|t|threads|snapchat|play\.google|apps\.apple|maps\.google|goo|bit)\.(com|be|me|net|gl|ly)$/i;
const baseDomain = (h) => { const p = h.replace(/^www\./, "").split("."); return p.slice(p.length > 2 && p[p.length - 2].length <= 3 && p[p.length - 1].length === 2 ? -3 : -2).join("."); };
const QUESTION = /\?\s*$|^(who|what|when|where|why|how|which|can|does|do|is|are|should)\s/i;
const plural = (n, one, many = one + "s") => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "\u2026" : s);

function analyse({ url, html, headers = {}, robots, sitemap, llms, ms = 0, bytes = 0, truncated = false, now = new Date() }) {
  const p = parse(html);
  const u = new URL(url); const site = baseDomain(u.hostname); const home = u.origin;
  const meta = (k) => { const m = p.metas.find((x) => (x.name || x.property || "").toLowerCase() === k); return m ? (m.content || "").trim() : ""; };
  const words = countWords(p.text);
  const schema = readSchema(p.jsonld);
  const rb = parseRobots(robots.state === "found" ? robots.text : "");
  const path = u.pathname + u.search;
  const bots = BOTS.map((b) => ({ ...b, allowed: robots.state === "unknown" ? null : robotsAllows(rb, b.name, path) }));
  const links = p.anchors.map((a) => { try { return { ...a, u: new URL(a.href, url) }; } catch { return null; } }).filter((a) => a && /^https?:$/.test(a.u.protocol));
  const internal = new Set(links.filter((a) => baseDomain(a.u.hostname) === site && a.u.pathname !== u.pathname).map((a) => a.u.origin + a.u.pathname));
  const outside = new Set(links.filter((a) => baseDomain(a.u.hostname) !== site && !SOCIAL.test(a.u.hostname.replace(/^www\./, ""))).map((a) => baseDomain(a.u.hostname)));
  const brand = meta("og:site_name") || p.title.split(/\s[|\u2013\u2014\u00b7-]\s|:\s/)[0] || site;
  const robotsMeta = `${p.metas.filter((m) => /^(robots|googlebot)$/i.test(m.name || "")).map((m) => m.content || "").join(",")},${headers["x-robots-tag"] || ""}`.toLowerCase();

  const checks = [];
  // score: 1 = in place, 0.5 = partly there, 0 = missing
  const check = (kind, group, id, weight, name, why, [score, found, fix = "", code = ""]) =>
    checks.push({ kind, group, id, weight, name, why, status: score >= 1 ? "pass" : score > 0 ? "partial" : "fail", points: Math.round(weight * score * 10) / 10, found, fix: score >= 1 ? "" : fix, code: score >= 1 ? "" : code });
  const geo = (...a) => check("geo", ...a), seo = (...a) => check("seo", ...a);

  // ---------- GEO: can assistants reach and read it? ----------
  const answerBots = bots.filter((b) => b.use === "answers"), shut = answerBots.filter((b) => b.allowed === false);
  geo("Reach", "ai-access", 14, "AI search crawlers are allowed in", "An assistant can't cite a page its crawler is told not to open.",
    robots.state === "unknown" ? [0.5, "robots.txt didn't load properly, so the crawler rules couldn't be read.", "Make sure /robots.txt loads. Some crawlers stay away while it returns an error."]
      : shut.length ? [1 - shut.length / answerBots.length, `robots.txt blocks ${shut.map((b) => `${b.name} (${b.who})`).join(", ")}.`, "Allow the crawlers that feed AI answers. You can still block the training-only ones.", shut.map((b) => `User-agent: ${b.name}\nAllow: /`).join("\n\n")]
        : [1, robots.state === "found" ? "robots.txt lets all six answer crawlers read this page." : "There is no robots.txt, so nothing is blocked."]);
  geo("Reach", "raw-text", 16, "The text is there without JavaScript", "Many AI crawlers read only the HTML the server sends and don't run scripts.",
    words >= 300 ? [1, `${plural(words, "word")} can be read straight from the HTML.`]
      : [words >= 100 ? 0.5 : 0, `Only ${plural(words, "word")} can be read without running scripts.`, p.scripts && words < 100 ? "The page is probably built in the browser. Send the main text in the HTML itself, using server rendering or a static build." : "Add real text to the page: what you do, who it's for, and the facts people ask about. Aim for at least 300 words."]);
  const noSnippet = /nosnippet|max-snippet:\s*0(?!\d)/.test(robotsMeta);
  geo("Reach", "snippets", 5, "Search engines may quote the page", "A no-snippet rule also keeps the text out of Google's AI Overviews.",
    noSnippet ? [0, "The page tells search engines not to show any of its text.", "Remove nosnippet or max-snippet:0 from the robots meta tag or X-Robots-Tag header."] : [1, "No rule stops the text from being quoted."]);

  // ---------- GEO: can they tell what it is? ----------
  const SPECIFIC = schema.types.filter((t) => !/^(WebSite|WebPage|BreadcrumbList|ListItem|SearchAction|EntryPoint|ImageObject|PropertyValueSpecification|ReadAction)$/.test(t));
  const schemaCode = `<script type="application/ld+json">\n${JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: clip(brand, 60), url: home + "/", logo: home + "/logo.png", description: "One sentence on what you do and for whom.", sameAs: ["https://www.linkedin.com/company/your-page"] }, null, 2).replace(/</g, "\\u003c")}\n</script>`;
  geo("Understand", "schema", 10, "Structured data describes the page", "It states in a fixed format what the page is about, so nothing has to be guessed.",
    SPECIFIC.length ? [1, `Found ${clip(SPECIFIC.slice(0, 6).join(", "), 140)}.`]
      : schema.nodes.length ? [0.5, `Only general types were found (${clip(schema.types.join(", "), 100)}).`, "Add a type that says what you are, such as Organization, Person, Product or LocalBusiness.", schemaCode]
        : schema.broken ? [0, `${plural(schema.broken, "structured data block")} couldn't be read because the JSON is broken.`, "Fix the JSON, then test it with Google's Rich Results Test."]
          : [0, "No JSON-LD structured data was found.", "Add a block like this to the page's head and fill in your own details.", schemaCode]);
  const ENTITY = /^(Organization|Person|Corporation|LocalBusiness|Product|SoftwareApplication|WebApplication|EducationalOrganization|CollegeOrUniversity|NGO|OnlineStore|OnlineBusiness|Store|Restaurant|Hotel|Brand|ProfessionalService|NewsMediaOrganization|GovernmentOrganization)$/;
  const entities = schema.nodes.filter((x) => schema.typesOf(x).some((t) => ENTITY.test(t)));
  const same = entities.some((x) => [].concat(x.sameAs || []).filter(Boolean).length);
  geo("Understand", "entity", 8, "It's tied to a known identity", "Links to your official profiles help an assistant tell you apart from others with a similar name.",
    same ? [1, "The structured data links to official profiles elsewhere."]
      : entities.length ? [0.5, "The page names who it's about, but doesn't link to any official profiles.", "Add sameAs with the addresses of your LinkedIn, Wikipedia, GitHub or other official pages.", '"sameAs": [\n  "https://www.linkedin.com/company/your-page",\n  "https://www.wikidata.org/wiki/your-item"\n]']
        : [0, "Nothing in the structured data says which organisation, person or product this is.", "Add an Organization, Person or Product entry with sameAs links to your official profiles."]);
  const start = [meta("description"), ...p.paragraphs.slice(0, 6)].join(" \n ").slice(0, 2500);
  const tokens = [brand, site.split(".")[0]].map((x) => x.toLowerCase().trim()).filter((x) => x.length > 1);
  const defines = start.split(/(?<=[.!?])\s|\n/).some((s) => { const l = s.toLowerCase(); return tokens.some((t) => { const at = l.indexOf(t); return at >= 0 && /^[^.]{0,60}?\b(is|are|was|helps?|makes?|provides?|offers?|builds?|sells?|gives?|lets?|brings?|connects?)\b/.test(l.slice(at + t.length)); }); });
  const firstLong = p.paragraphs.slice(0, 6).some((x) => countWords(x) >= 15);
  geo("Understand", "definition", 6, "It says plainly what it is", "A sentence like \u201cX is a Y that does Z\u201d is easy for an assistant to lift into an answer.",
    defines ? [1, "The opening text defines the subject in a full sentence."]
      : [firstLong ? 0.5 : 0, firstLong ? "There is an opening paragraph, but no plain \u201cX is a\u2026\u201d sentence was spotted." : "The page doesn't open with a sentence saying what it is.", `Start with one clear sentence, for example: \u201c${clip(brand, 50)} is a [what it is] that helps [who] to [do what].\u201d`]);
  const qs = p.headings.filter((h) => h.level > 1 && QUESTION.test(h.text) && countWords(h.text) > 2), faq = schema.types.includes("FAQPage") || schema.types.includes("QAPage");
  geo("Understand", "questions", 6, "It answers real questions", "People ask assistants full questions, and a heading that matches one points straight to the answer.",
    qs.length >= 2 || faq ? [1, qs.length ? `${plural(qs.length, "heading")} asked as a question, such as \u201c${clip(qs[0].text, 80)}\u201d.` : "The page has question-and-answer structured data."]
      : [qs.length ? 0.5 : 0, qs.length ? `Only one question heading: \u201c${clip(qs[0].text, 80)}\u201d.` : "No headings are written as questions.", "Add three to five questions your customers really ask as headings, each followed by a two or three sentence answer."]);

  // ---------- GEO: is there something worth citing? ----------
  const stats = (p.text.match(/(?:[$\u20ac\u00a3\u20b9]\s?\d[\d,.]{0,15})|\b\d[\d,.]{0,15}\s?(?:%|\+|x\b|percent|per cent|million|billion|crore|lakh|cr\b|bn\b|k\b|years?|months?|weeks?|days?|hours?|minutes?|countries|cities|customers|users|people|members|students|companies|kg|km|gb|mb)|\b\d{1,3}(?:,\d{2,3}){1,5}\b/gi) || []);
  geo("Cite", "numbers", 9, "It gives specific numbers", "In the 2024 study that named GEO, adding statistics was one of the changes that raised visibility most.",
    stats.length >= 5 ? [1, `${plural(stats.length, "specific figure")} found, such as ${[...new Set(stats.map((s) => s.trim()))].slice(0, 3).join(", ")}.`]
      : [stats.length >= 2 ? 0.5 : 0, stats.length ? `Only ${plural(stats.length, "specific figure")} found.` : "No specific figures were found.", "Swap vague claims for figures you can back up. \u201cTrusted by many\u201d becomes \u201cused by 1,200 shops in 14 cities\u201d."]);
  geo("Cite", "sources", 8, "It links to its sources", "Citing outside sources was another of the strongest changes in that study.",
    outside.size >= 3 ? [1, `Links out to ${plural(outside.size, "other site")}, such as ${[...outside].slice(0, 3).join(", ")}.`]
      : [outside.size ? 0.5 : 0, outside.size ? `Links to ${plural(outside.size, "other site")} (${[...outside].join(", ")}).` : "No links to outside sources were found. Social profiles aren't counted.", "Where you make a claim, link to the report, standard or news story behind it."]);
  const dates = [...schema.nodes.flatMap((x) => [x.dateModified, x.datePublished]), meta("article:modified_time"), meta("article:published_time"), meta("og:updated_time"), ...p.times].map((d) => (typeof d === "string" ? Date.parse(d) : NaN)).filter((d) => d > 0 && d <= +now + 864e5);
  const latest = dates.length ? Math.max(...dates) : 0, months = Math.floor((+now - latest) / 2629800000);
  geo("Cite", "fresh", 6, "It shows when it was updated", "A clear date lets an assistant trust that the facts are current.",
    latest ? (months <= 12 ? [1, `Dated ${new Date(latest).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.`] : [0.5, `The newest date on the page is ${plural(months, "month")} old.`, "Review the page, then update the visible date and dateModified."])
      : [0, "No machine-readable date was found.", "Show a last-updated date.", `<time datetime="${now.toISOString().slice(0, 10)}">Updated ${now.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</time>`]);
  const quoted = p.quotes + (p.text.match(/\u201c[^\u201d]{30,400}\u201d/g) || []).length;
  geo("Cite", "quotes", 5, "It quotes real people", "Quotations were the third strong change in the study.",
    quoted ? [1, `${plural(quoted, "quotation")} found.`] : [0, "No quotations were found.", "Add a real quote from a customer, expert or founder, with their name and role. Never invent one."]);
  const authored = !!(meta("author") || meta("article:author") || p.links.some((l) => /author/i.test(l.rel || "")) || p.anchors.some((a) => /\bauthor\b/i.test(a.rel)) || schema.nodes.some((x) => x.author));
  const about = links.some((a) => /about|contact|team|who-we-are/i.test(a.u.pathname + a.u.hash) || /^(about|contact|our team|who we are)/i.test(a.text));
  geo("Cite", "author", 4, "Someone stands behind it", "Named authors and a findable About page are signs of a trustworthy source.",
    authored ? [1, "The page names its author."] : about ? [0.5, "There is an About or Contact page, but no named author.", "Name who wrote or is responsible for the page.", `<meta name="author" content="${clip(brand, 60).replace(/[<>"&]/g, "")}">`] : [0, "No author and no About or Contact link were found.", "Name who is responsible for the page and link to an About page."]);
  geo("Cite", "llms", 3, "It has an llms.txt summary", "This is a proposed standard, and no major assistant has confirmed relying on it. It's cheap to add, so it counts for little here.",
    llms ? [1, "llms.txt is in place."] : [0, "There is no llms.txt.", "Add a short plain-text summary at /llms.txt once the bigger gaps are closed.", `# ${clip(brand, 60)}\n\n> One sentence on what this is.\n\n## Key pages\n- [About](${home}/about): who we are`]);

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

  const total = (kind) => Math.round(checks.filter((c) => c.kind === kind).reduce((s, c) => s + c.points, 0));
  const notes = [];
  let g = total("geo"), s = total("seo");
  // Some faults outweigh everything else, so they cap the score.
  if (shut.length === answerBots.length && g > 30) { g = 30; notes.push("The GEO score is capped at 30 because every AI search crawler is blocked."); }
  if ((noindex || gBlocked) && s > 30) { s = 30; notes.push("The SEO score is capped at 30 because search engines are told not to list this page."); }
  if (truncated) notes.push("This page is very large, so only the first part was read.");
  return {
    url, host: u.hostname.replace(/^www\./, ""), title: clip(p.title, 160), checkedAt: now.toISOString(),
    scores: { geo: g, seo: s, overall: Math.round(g * 0.6 + s * 0.4) },
    facts: { words, ms, kb: Math.round(bytes / 1024), schemaTypes: schema.types.slice(0, 20) },
    bots, checks, notes,
  };
}

module.exports = { analyse, parse, parseRobots, robotsAllows, countWords };
