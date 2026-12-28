// ============================================================
//  GEO build: run `node build.js` after editing js/data.js.
//  AI crawlers (GPTBot, ClaudeBot, PerplexityBot…) usually don't run
//  JavaScript, so this writes the facts into plain HTML they can read:
//    • profile.html : a static, question-led profile page (no JS)
//    • index.html   : structured data + a static résumé inside #resume
//    • llms.txt     : a plain-text summary for AI tools
//    • sitemap.xml  : only when data.siteUrl is set
// ============================================================
const fs = require("fs");
global.window = {};
require("./js/data.js");
const D = window.PORTFOLIO;

// ---------- edits made on the admin page (content/site.json) go on top of js/data.js ----------
const edits = JSON.parse(fs.readFileSync("content/site.json", "utf8"));
for (const k of Object.keys(edits)) D[k] = k === "profile" ? Object.assign({}, D.profile, edits.profile) : edits[k];
// the home page only needs to know a post exists, not its whole text
const light = { ...edits }; delete light.posts;
const safeJson = JSON.stringify(light).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
fs.writeFileSync("js/content.js", `// Written by build.js from content/site.json. Don't edit this file.\n(function (D, E) { Object.keys(E).forEach(function (k) { D[k] = k === "profile" ? Object.assign({}, D.profile, E.profile) : E[k]; }); })(window.PORTFOLIO, ${safeJson});\n`);
const stamp = (f) => require("crypto").createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 10);
const restamp = (html) => html.replace(/\b(js\/(?:data|content|admin|students|recommend|ai-index|league|about-me|driver|play|guard|post|app|awards|geo-check|geo-track|boot)\.js|css\/(?:site|admin|tools|driver|blog|geo-check|style\.min)\.css)(\?v=\w*)?/g, (_, f) => `${f}?v=${stamp(f)}`);
const P = D.profile;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const strip = (s) => String(s ?? "").replace(/\*([^*]+)\*/g, "$1");
const base = (D.siteUrl || "").replace(/\/+$/, "");
const abs = (path) => (base ? `${base}/${path.replace(/^\.?\//, "")}` : path);
// ---------- the header and footer every page outside the home page shares ----------
const hasBlog = (D.posts || []).some((p) => p && !p.draft && p.title && p.body);
const siteHead = (cur, up = "./") => {
  const r = up === "/" ? "/" : "";
  const item = (href, label, on) => `<a href="${href}"${on ? ` aria-current="${on}"` : ""}>${label}</a>`;
  return `<header class="sb"><div class="sb-in"><a class="sb-logo" href="${up}" aria-label="${esc(P.name)}, home"><span class="sb-crest" aria-hidden="true"><b>CT</b></span><span class="sb-name">${esc(P.name)}</span></a>
<nav class="sb-nav" aria-label="Site">${item(up, "Home")}${item(up + "#about", "About")}${item(up + "#work", "Work")}${item(up + "#research", "Research")}${item(r + "tools.html", `<span class="wide-only">Free </span>tools`, cur === "tools" ? "page" : cur === "tool" ? "true" : "")}${hasBlog ? item(r + "blog.html", "Blog", cur === "blog" ? "page" : cur === "post" ? "true" : "") : ""}${item(up + "#contact", "Contact")}</nav>
<div class="sb-right"><button type="button" class="sb-theme" aria-label="Switch between dark and light mode"><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/></svg></button><a class="sb-cv" href="${up}?view=resume">Résumé</a></div></div></header>`;
};
const footLinks = (up = "./") => {
  const r = up === "/" ? "/" : "";
  const group = (title, links) => `<nav aria-label="${title}"><p class="sf-h">${title}</p>${links.map(([h, t]) => `<a href="${h}"${/^https?:/.test(h) ? ' rel="me noopener" target="_blank"' : ""}>${t}</a>`).join("")}</nav>`;
  return `<div class="sf-who"><p class="sf-name">${esc(P.name)}</p><p>I study business at O.P. Jindal Global University and check every fact on this site myself. Found a mistake? <a href="mailto:${esc(P.email)}?subject=${encodeURIComponent("A mistake on your website")}">Tell me</a>.</p></div>
${group("Free tools", [["geo-check.html", "Check a website"], ["about-me.html", "What AI says about you"], ["ai-index.html", "India AI index"], ["league.html", "MBA college league"], ["students.html", "For students"]].map(([h, t]) => [r + h, t]))}
${group("About me", [["profile.html", "Profile as text"], ["press.html", "Press kit"], ["blog.html", "Blog"], ["recommend.html", "Write a recommendation"]].map(([h, t]) => [r + h, t]))}
${group("Elsewhere", [[esc(P.linkedin), "LinkedIn"], [esc(P.github), "GitHub"], [`mailto:${esc(P.email)}`, "Email"]])}`;
};
const siteFoot = (up) => `<footer class="sf"><div class="sf-in">${footLinks(up)}
<div class="sf-end"><p>© ${new Date().getFullYear()} ${esc(P.name)}</p></div></div></footer>`;
const dress = (html, cur) => html
  .replace(/<header class="(?:bar|sb)">[\s\S]*?<\/header>/, () => siteHead(cur))
  .replace(/<\/main>\s*(?:<footer class="sf">[\s\S]*?<\/footer>)?/, () => `</main>\n${siteFoot()}\n`);
const today = new Date();
const iso = today.toISOString().slice(0, 10);
const human = today.toLocaleDateString("en-GB", { month: "long", year: "numeric" });

const firstOrg = (o) => o.split(", ")[0];
const entity =
  `Chennuru Tejith is an Indian business student pursuing an integrated BBA (Hons.) + MBA at O.P. Jindal Global University (2024 to 2029, CGPA 7.9/8), ` +
  `from Hyderabad, with experience as ${D.experience.map((e) => `${e.role} at ${firstOrg(e.org)}`).join(", ").replace(/, ([^,]*)$/, " and $1").replace(/\.$/, "")}.`;

// ---------- structured data ----------
const person = {
  "@type": "Person",
  "@id": abs("#person"),
  name: P.name,
  alternateName: "Tejith Chennuru",
  description: entity,
  jobTitle: P.title,
  url: base || undefined,
  image: abs(D.photoReal || D.photo || "assets/crest-512.png"),
  homeLocation: { "@type": "Place", name: "Hyderabad, Telangana, India" },
  alumniOf: { "@type": "CollegeOrUniversity", name: "O.P. Jindal Global University", address: "Sonipat, Haryana, India" },
  knowsLanguage: ["English", "Telugu", "Hindi", "French"],
  knowsAbout: ["Generative Engine Optimization", ...new Set(D.gyms.flatMap((g) => g.moves))].slice(0, 20),
  hasCredential: D.certifications.map((c) => ({ "@type": "EducationalOccupationalCredential", name: c.name, recognizedBy: { "@type": "Organization", name: c.issuer } })),
  award: D.achievements.map((a) => `${a.text} (${a.year})`),
  hasOccupation: D.experience.map((e) => ({ "@type": "Occupation", name: e.role, description: `${firstOrg(e.org)}, ${e.when}` })),
  sameAs: [P.linkedin, P.github],
};
const graph = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "ProfilePage", name: `${P.name}, Portfolio`, dateModified: iso, url: base || undefined, mainEntity: { "@id": person["@id"] } },
    person,
    { "@type": "FAQPage", mainEntity: (D.faq || []).map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ],
};
const jsonld = `<script type="application/ld+json">${JSON.stringify(graph).replace(/</g, "\\u003c")}</script>`;
const crumbs = (name, path) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
  { "@type": "ListItem", position: 1, name: "Home", item: abs("./") || "./" },
  { "@type": "ListItem", position: 2, name, item: abs(path) },
] })}</script>`;

// ---------- static résumé (inside #resume, replaced by the app on load) ----------
const staticResume = `<div class="resume"><div class="r-sheet">
<header class="r-head"><p class="r-name" role="heading" aria-level="1">${esc(P.name)}</p><p class="r-role">${esc(P.title)} · BBA + MBA, O.P. Jindal Global University</p><p>${esc(entity)}</p></header>
<section class="r-sec"><h2>Experience</h2><div>${D.experience.map((e) => `<div class="r-item"><h3>${esc(e.role)}, ${esc(firstOrg(e.org))}</h3><p>${esc(e.when)}</p><ul>${e.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}</div></section>
<section class="r-sec"><h2>Leadership</h2><ul>${D.leadership.map((l) => `<li>${esc(l.role)}, ${esc(l.org)} (${esc(l.when)})</li>`).join("")}</ul></section>
<section class="r-sec"><h2>Education</h2><ul>${D.education.map((e) => `<li>${esc(e.degree)}, ${esc(e.school)} (${esc(e.when)}, ${esc(e.score)})</li>`).join("")}</ul></section>
<section class="r-sec"><h2>Honours</h2><ul>${D.achievements.map((a) => `<li>${esc(a.text)} (${esc(a.year)})</li>`).join("")}</ul></section>
<p><a href="profile.html">Full text profile</a></p>
</div></div>`;

// ---------- profile.html (the text needs no JavaScript; scripts only handle the theme and menu) ----------
const emailSafe = P.email.replace("@", " [at] ").replace(/\./g, " [dot] ");
const a = D.availability || {};
const q = (h, body) => `<section><h2>${h}</h2>${body}</section>`;
const og = (t, d, path) => `<meta property="og:title" content="${esc(t)}" />
<meta property="og:description" content="${esc(d)}" />
<meta property="og:type" content="profile" />
<meta property="og:url" content="${esc(abs(path))}" />
<meta property="og:image" content="${esc(abs("assets/og.png"))}" />
<meta name="twitter:card" content="summary_large_image" />`;
const pageStyle = (html) => html.match(/<style>[\s\S]*?<\/style>/)[0];
const profile = `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'" />
<title>Chennuru Tejith | Profile</title>
<meta name="description" content="Chennuru Tejith is a BBA + MBA student at O.P. Jindal Global University, from Hyderabad. His internships, projects, research, awards and contact details on one page." />
${og(`${P.name} | Profile`, "Chennuru Tejith is a BBA + MBA student at O.P. Jindal Global University, from Hyderabad. His internships, projects, research, awards and contact details on one page.", "profile.html")}
<meta name="author" content="${esc(P.name)}" />
${base ? `<link rel="canonical" href="${esc(abs("profile.html"))}" />` : ""}
<link rel="icon" type="image/png" href="assets/favicon-64.png" />
<link rel="stylesheet" href="css/site.css" />
<script src="js/boot.js"></script>
<link rel="stylesheet" href="css/geo-check.css" />
${jsonld}
${crumbs("Text profile", "profile.html")}
<style>
article { max-width: 760px; padding: 64px 0 96px; }
h2 { margin: 48px 0 12px; padding-top: 24px; border-top: 1px solid var(--line); font-size: 30px; line-height: 1.15; }
h3 { margin: 20px 0 4px; font-size: 19px; }
article p, article li { color: var(--ink-2); } .meta { margin-top: 0; color: var(--ink-3); }
.kit { display: grid; grid-template-columns: minmax(0, 160px) minmax(0, 160px) 1fr; gap: 24px; align-items: center; }
.kit img { width: 100%; height: auto; aspect-ratio: 1; object-fit: cover; border: 1px solid var(--line-3); }
blockquote, article pre { margin: 0; padding: 18px var(--inset); background: var(--bg-1); border: 1px solid var(--line); border-radius: 4px; white-space: pre-wrap; font: inherit; }
@media (max-width: 640px) { .kit { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .kit > :last-child { grid-column: 1 / -1; } }
</style>
</head>
<body>
${siteHead()}
<main>
<article>
<h1>Chennuru Tejith</h1>
<p>${esc(entity)}</p>
<p class="meta">By ${esc(P.name)} · Last updated <time datetime="${iso}">${esc(human)}</time> · <a href="./">Interactive portfolio</a> · <a href="press.html">Press kit</a> · <a href="${esc(P.cv)}">CV (PDF)</a></p>

${q("Who is Chennuru Tejith?", `<p>${esc(P.summary)}</p><p>Languages: ${esc(P.languages.join(", "))}.</p>`)}

${q("What has Chennuru Tejith worked on?", D.experience.map((e) => `<h3>${esc(e.role)}, ${esc(firstOrg(e.org))}</h3><p class="meta">${esc(e.when)}</p><ul>${e.points.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`).join(""))}

${q("What leadership roles has he held?", `<ul>${D.leadership.map((l) => `<li><strong>${esc(l.role)}</strong>, ${esc(l.org)} (${esc(l.when)})</li>`).join("")}</ul>`)}

${q("What are his core skills?", D.gyms.map((g) => `<h3>${esc(g.domain)}</h3><p>${esc(g.moves.join(", "))}.</p><p class="meta">Evidence: ${esc(g.battles.map((b) => `${b.role}, ${firstOrg(b.org)}`).join("; "))}</p>`).join(""))}

${q("How does he work?", `<ul>${D.principles.map((p) => `<li><strong>${esc(p.title)}.</strong> ${esc(p.text)} Example: ${esc(p.proof)}</li>`).join("")}</ul>`)}

${q("What has he built?", `<ul>${D.projects.map((x) => `<li><strong>${esc(x.name)}</strong>: ${esc(x.blurb)}${x.live ? ` <a href="${esc(x.live)}">Live app</a>` : ""}${x.repo ? ` <a href="${esc(x.repo)}">Source</a>` : ""}</li>`).join("")}</ul>`)}

${q("What research is he doing?", `<ul>${D.writing.map((w) => `<li><strong>${esc(w.title)}</strong> (${esc(w.kind)}, ${esc(w.date)}${w.status ? `, ${esc(w.status)}` : ""}): ${esc(w.summary)}</li>`).join("")}</ul>`)}

${(D.geoBaf || []).length ? q("How is his research applied to this website?", `<p>The GEO Business Adoption Framework (GEO-BAF) from his paper, run on this portfolio:</p><ol>${D.geoBaf.map((b) => `<li><strong>${esc(b.phase)}</strong> (${b.status === "done" ? "done" : "next"}): ${esc(b.detail)}</li>`).join("")}</ol>`) : ""}

${(D.recommendations || []).length ? q("What do people say about him?", D.recommendations.map((r) => `<blockquote><p>${esc(r.quote)}</p></blockquote><p class="meta">${esc([r.name, r.role, r.org].filter(Boolean).join(", "))}</p>`).join("")) : ""}
${q("Education", `<ul>${D.education.map((e) => `<li>${esc(e.degree)}, ${esc(e.school)} (${esc(e.when)}; ${esc(e.score)})</li>`).join("")}${D.certifications.map((c) => `<li>${esc(c.name)}, ${esc(c.issuer)}</li>`).join("")}</ul>`)}

${q("Awards and recognition", `<ul>${D.achievements.map((x) => `<li>${esc(x.text)} (${esc(x.year)})</li>`).join("")}</ul>`)}

${a.windows ? q("When is he available?", `<p>${esc(a.type)} · ${esc(a.windows.join(" and "))} · ${esc(a.locations)}. Roles: ${esc(a.roles.join(", "))}. Typical reply: ${esc(a.response)}.</p>`) : ""}

${q("Frequently asked questions", (D.faq || []).map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join(""))}

${q("How can I contact Chennuru Tejith?", `<p>LinkedIn: <a href="${esc(P.linkedin)}">${esc(P.linkedin)}</a><br />GitHub: <a href="${esc(P.github)}">${esc(P.github)}</a><br />Email: ${esc(emailSafe)}</p>`)}
</article>
</main>
${siteFoot()}
<script src="js/guard.js"></script>
</body>
</html>
`;
fs.writeFileSync("profile.html", restamp(profile));

// ---------- llms.txt ----------
const llms = `# Chennuru Tejith

> ${entity}

Last updated: ${iso}

## Short bio (about 25 words)
${(D.bios || {}).short || ""}

## Long bio (about 100 words)
${(D.bios || {}).long || ""}

## Key facts
- Programme: Integrated BBA (Hons.) + MBA, O.P. Jindal Global University, Sonipat (Aug 2024 to Aug 2029), CGPA 7.9 / 8.00
${D.experience.map((e) => `- ${e.role}, ${firstOrg(e.org)} (${e.when}): ${e.points[0]}`).join("\n")}
${D.leadership.map((l) => `- ${l.role}, ${l.org} (${l.when})`).join("\n")}
- Languages: ${P.languages.join(", ")}
${a.windows ? `- Availability: ${a.type}, ${a.windows.join(" and ")}, ${a.locations}` : ""}

## Research
${D.writing.map((w) => `- ${w.title} (${w.kind}, ${w.status || w.date}): ${w.summary}`).join("\n")}

## GEO-BAF applied to this site
${(D.geoBaf || []).map((b, i) => `${i + 1}. ${b.phase} (${b.status}): ${b.detail}`).join("\n")}

## Pages
- [Interactive portfolio](${abs("./") || "./"}): the main site
- [Text profile](${abs("profile.html")}): every fact on one plain page
- [Press kit](${abs("press.html")}): bios, crest and citation
- [GEO Check](${abs("geo-check.html")}): free tool that scores a page with the GEO-CER rubric from the paper and shows what to fix
- [Citation tracker](${abs("geo-track.html")}): free tool that measures how often AI tools show a website, over repeated runs
- [Test results](${abs("geo-tests.html")}): how reliable GEO Check is, including what went badly
- [India AI-Readiness Index](${abs("ai-index.html")}): whether AI search can read the home pages of the NIFTY 50 and India's top 50 universities
- [AI Visibility League: MBA colleges in India](${abs("league.html")}): which MBA colleges ChatGPT, Gemini, Google AI Mode and Copilot name, counted across 120 answers
- [Free tools](${abs("tools.html")}): everything here that anyone can use
- [What does the internet say about me?](${abs("about-me.html")}): a self-check of your own pages and of what AI tools say about you
- [Student tools](${abs("students.html")}): internship messages, application tracker, AI source checks
- [Campazz](https://campazz.vercel.app/): an app where students with a university email find someone who has already done what they want to do next, such as an exchange, a master's, a startup or an internship, and ask them about it. It is open to students at more than 13,000 universities
- [CV (PDF)](${abs(P.cv)})

## Change log
${(D.changelog || []).map((c) => c.items.map((i) => `- ${c.month}: ${i}`).join("\n")).join("\n")}

## Elsewhere
- [LinkedIn](${P.linkedin})
- [GitHub](${P.github})
`;
fs.writeFileSync("llms.txt", llms);

// ---------- citation for the research paper (APA 7) ----------
const paper = D.writing[0];
const [given, family] = [P.name.split(" ")[1], P.name.split(" ")[0]];
const apa = paper ? `${family}, ${given[0]}. (${paper.date}). ${paper.title}${paper.status ? " [Unpublished manuscript]" : ""}. O.P. Jindal Global University.${paper.url ? " " + paper.url : ""}` : "";

// ---------- press.html (press kit, no JavaScript) ----------
const bios = D.bios || {};
const press = `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'" />
<title>Chennuru Tejith | Press kit</title>
<meta name="description" content="Short and long bios, photo, crest and citation for anyone introducing or writing about Chennuru Tejith." />
${og(`${P.name} | Press kit`, "Bios, photo, crest and citation.", "press.html")}
${base ? `<link rel="canonical" href="${esc(abs("press.html"))}" />` : ""}
<link rel="icon" type="image/png" href="assets/favicon-64.png" />
<link rel="stylesheet" href="css/site.css" />
<script src="js/boot.js"></script>
<link rel="stylesheet" href="css/geo-check.css" />
${crumbs("Press kit", "press.html")}
${pageStyle(profile)}
</head>
<body>
${siteHead()}
<main>
<article>
<h1>Press kit</h1>
<p>Everything you need to introduce or write about ${esc(P.name)}. Free to use with credit.</p>
<p class="meta">Last updated <time datetime="${iso}">${esc(human)}</time> · <a href="./">Portfolio</a> · <a href="profile.html">Text profile</a></p>

${q("Short bio (about 25 words)", `<blockquote>${esc(bios.short || "")}</blockquote>`)}

${q("Long bio (about 100 words)", `<blockquote>${esc(bios.long || "")}</blockquote>`)}

${q("Crest and photo", `<div class="kit">${(D.photoReal || D.photo) ? `<img src="${esc(D.photoReal || D.photo)}" alt="Portrait of ${esc(P.name)}" width="160" height="188" style="object-fit:cover;background:#07133b" />` : ""}<img src="assets/crest-512.png" alt="CT crest" width="160" height="160" /><div><p><a href="assets/crest-512.png" download>Download the CT crest (PNG, 512 px)</a></p>${D.photo ? `<p><a href="${esc(D.photo)}" download>Download the portrait (WebP, transparent background)</a></p>` : "<p>Portrait photo: coming soon.</p>"}</div></div>`)}

${q("Quick facts", `<ul><li>Integrated BBA (Hons.) + MBA, O.P. Jindal Global University, 2024 to 2029, CGPA 7.9 / 8</li>${D.experience.map((e) => `<li>${esc(e.role)}, ${esc(firstOrg(e.org))} (${esc(e.when.split(" · ")[0])})</li>`).join("")}<li>Based in Hyderabad and Sonipat · ${esc(P.languages.map((l) => l.split(" (")[0]).join(", "))}</li></ul>`)}

${apa ? q("How to cite his research", `<pre>${esc(apa)}</pre>`) : ""}

${q("Contact", `<p>LinkedIn: <a href="${esc(P.linkedin)}">${esc(P.linkedin)}</a><br />Email: ${esc(emailSafe)}</p>`)}
</article>
</main>
${siteFoot()}
<script src="js/guard.js"></script>
</body>
</html>
`;
fs.writeFileSync("press.html", restamp(press));

// ---------- share pages: one per section, so link previews show that page's own card ----------
const SHARE = {
  work: ["Work", "Three internships, and a ₹4 Cr school build kept honest, step by step."],
  research: ["Research", "There Is No Page One: research on what businesses should measure as search moves to AI answers."],
  about: ["About", "Where the work happened, a slider through the years, honours and documents."],
  contact: ["Contact", "Internships, projects, or a conversation. Replies within 48 hours."],
};
const stubCss = `body{margin:0;min-height:100svh;display:grid;place-items:center;background:#03071e;color:#eadcc5;font:17px/1.6 Georgia,"Times New Roman",serif}a{color:#b58a57}`;
for (const [slug, [name, desc]] of Object.entries(SHARE)) {
  const title = `${name} | ${P.name}`;
  fs.writeFileSync(`${slug}.html`, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'self'; form-action 'none'" />
<meta http-equiv="refresh" content="0; url=./#${slug}" />
<meta name="robots" content="noindex, follow" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:type" content="website" />
<meta property="og:image" content="${esc(abs(`assets/og-${slug}.png`))}" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
${base ? `<meta property="og:url" content="${esc(abs(`${slug}.html`))}" />\n` : ""}<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="${esc(abs(`assets/og-${slug}.png`))}" />
<link rel="icon" type="image/png" href="assets/favicon-64.png" />
<style>${stubCss}</style>
</head>
<body><p><a href="./#${slug}">Continue to ${esc(name)} →</a></p></body>
</html>
`);
}

// ---------- 404.html ----------
fs.writeFileSync("404.html", `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; base-uri 'self'; form-action 'none'" />
<meta name="robots" content="noindex" />
<title>Page not found | ${esc(P.name)}</title>
<link rel="icon" type="image/png" href="/assets/favicon-64.png" />
<link rel="stylesheet" href="/css/site.css" />
<style>
:root { --bg: #03071e; --ink: #eadcc5; --ink2: #c9bea9; --ink4: #8f877a; --acc: #b58a57; --clay: #d8c3a0; --line: rgba(234, 220, 197,.17); color-scheme: dark; }
@media (prefers-color-scheme: light) { :root { --bg: #f4ede1; --ink: #03071e; --ink2: #1f2a4d; --ink4: #545c7c; --acc: #7a5530; --clay: #8a5a2b; --line: rgba(3, 7, 30,.18); color-scheme: light; } }
* { box-sizing: border-box; }
body { margin: 0; min-height: 100svh; display: grid; place-items: center; padding: 40px 20px; background: var(--bg); color: var(--ink); font: 17px/1.65 "Times New Roman", Tinos, Times, serif; }
main { width: min(760px, 100%); }
.crest { display: inline-grid; place-items: center; width: 56px; height: 56px; border: 1px solid var(--ink4); border-radius: 10px; font: 24px "Bell MT", "Libre Caslon Display", "Times New Roman", serif; text-decoration: none; color: var(--ink); }
.k { margin: 40px 0 14px; font: 17px "Times New Roman", Tinos, Times, serif; color: var(--ink2); }
h1 { margin: 0 0 18px; font: 400 clamp(56px, 10vw, 120px)/.95 "Bell MT", "Libre Caslon Display", "Times New Roman", serif; letter-spacing: -.02em; }
p { color: var(--ink2); margin: 0 0 34px; }
nav { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); border-top: 1px solid var(--line); }
nav a { padding: 16px 0; border-bottom: 1px solid var(--line); color: var(--ink); text-decoration: none; font: 400 22px "Bell MT", "Libre Caslon Display", "Times New Roman", serif; }
nav a:hover { color: var(--acc); }
:focus-visible { outline: 2px solid var(--acc); outline-offset: 3px; }
</style>
</head>
<body>
<main>
<a class="crest" href="/" aria-label="Home">CT</a>
<p class="k">Error 404</p>
<h1>This page took a wrong turn.</h1>
<p>The link may be old, or the address mistyped. Everything is still here:</p>
<nav aria-label="Pages">${["Home", ...Object.values(SHARE).map((x) => x[0])].map((n) => `<a href="/${n === "Home" ? "" : "#" + n.toLowerCase()}">${n}</a>`).join("")}</nav>
</main>
</body>
</html>
`);

// ---------- css/style.min.css: the stylesheet without comments and spare whitespace ----------
const css = fs.readFileSync("css/style.css", "utf8")
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ")
  .replace(/\s*([{};:,>])\s*/g, "$1")
  .replace(/;}/g, "}")
  .trim();
fs.writeFileSync("css/style.min.css", css);

// ---------- index.html: structured data + static résumé + updated date ----------
let idx = fs.readFileSync("index.html", "utf8");
const swap = (html, tag, content) => {
  const re = new RegExp(`<!-- BUILD:${tag} -->[\\s\\S]*?<!-- /BUILD:${tag} -->`);
  if (!re.test(html)) throw new Error(`index.html is missing the BUILD:${tag} markers`);
  return html.replace(re, `<!-- BUILD:${tag} -->${content}<!-- /BUILD:${tag} -->`);
};
idx = swap(idx, "JSONLD", jsonld);
idx = swap(idx, "META", base ? `<link rel="canonical" href="${esc(base)}/" /><meta property="og:url" content="${esc(base)}/" />` : "");
idx = swap(idx, "RESUME", staticResume);
idx = swap(idx, "FOOT", footLinks());
idx = swap(idx, "UPDATED", `<time datetime="${iso}">Updated ${esc(human)}</time>`);
if (base) idx = idx.replace(/content="assets\/og\.png"/g, `content="${esc(base)}/assets/og.png"`);
fs.writeFileSync("index.html", restamp(idx));
fs.writeFileSync("admin.html", restamp(fs.readFileSync("admin.html", "utf8")));

// ---------- India AI-Readiness Index (data/ai-index.json) ----------
{
  const X = JSON.parse(fs.readFileSync("data/ai-index.json", "utf8")), KIND = { c: "Company", u: "University" };
  const level = (r) => (r.bots === "blocked" || r.read === "no" ? 0 : 1); // the same order GEO Check uses to rank rivals
  const cmp = (a, b) => level(b) - level(a) || b.score - a.score || b.seo - a.seo;
  const ok = X.rows.filter((r) => !r.skip).sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name)), out = X.rows.filter((r) => r.skip).sort((a, b) => a.name.localeCompare(b.name));
  const rank = (r) => 1 + ok.filter((x) => cmp(x, r) < 0).length, slug = (n) => n.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const med = (l) => { const v = l.map((r) => r.score).sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const C = ok.filter((r) => r.kind === "c"), U = ok.filter((r) => r.kind === "u"), n = (l, f) => l.filter(f).length;
  const day = new Date(X.checked + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const bot = { open: ["pass", "Allowed"], blocked: ["fail", "Blocked"], unknown: ["partial", "Unclear"] }, read = { yes: ["pass", "Yes"], partly: ["partial", "Partly"], no: ["fail", "No"] };
  const row = (r) => `<tr id="${slug(r.name)}" data-k="${r.kind}" data-l="${level(r)}" data-s="${r.score}" data-o="${r.seo}"><td class="r">${rank(r)}</td><th scope="row">${esc(r.name)}<span>${KIND[r.kind]} · ${esc(r.host)}</span></th><td class="${bot[r.bots][0]}" data-l="AI search crawlers">${bot[r.bots][1]}</td><td class="${read[r.read][0]}" data-l="Readable">${read[r.read][1]}</td><td class="n" data-l="Readiness">${r.score} of 12</td><td class="n" data-l="SEO basics">${r.seo} of 100</td><td><a href="geo-check.html?url=${encodeURIComponent(r.host)}" aria-label="Check ${esc(r.name)} now">Check now</a></td></tr>`;
  const T = { TOTAL: X.rows.length, SCORED: ok.length, DAY: esc(day), ISO: X.checked, OPEN: n(ok, (r) => r.bots === "open"), SHUT: n(ok, (r) => r.bots === "blocked"), UNREAD: n(ok, (r) => r.read === "no"), PARTLY: n(ok, (r) => r.read === "partly"), MEDC: med(C), MEDU: med(U), NC: C.length, NU: U.length, NSKIP: out.length, SCHEMA: n(ok, (r) => r.schema > 0), LLMS: n(ok, (r) => r.llms), DATED: n(ok, (r) => r.items[4] === "2"),
    ROWS: ok.map(row).join("\n"), SKIP: out.map((r) => `<li>${esc(r.name)} (${esc(r.host)}): ${esc(r.skip)}</li>`).join("\n") };
  const page = fs.readFileSync("data/ai-index.template.txt", "utf8").replace(/\{\{([A-Z]+)\}\}/g, (_, k) => { if (!(k in T)) throw new Error("ai-index: no value for " + k); return T[k]; });
  fs.writeFileSync("ai-index.html", restamp(dress(page, "tool")));
}
// ---------- AI Visibility League (data/ai-league.json, made by tools/league/score.py) ----------
{
  const X = JSON.parse(fs.readFileSync("data/ai-league.json", "utf8")), C = X.colleges, N = X.answers, per = X.tools.length * X.runs;
  const slug = (n) => n.toLowerCase().replace(/&/g, "and").replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const day = (d, o) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...o }), list = (a) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);
  // other names people may search for
  const AKA = { "XLRI Jamshedpur": "Xavier School of Management", "SPJIMR Mumbai": "SP Jain Institute of Management and Research", "FMS Delhi": "Faculty of Management Studies, Delhi University", "MDI Gurgaon": "Management Development Institute Gurugram", "ISB Hyderabad and Mohali": "Indian School of Business", "NMIMS Mumbai": "Narsee Monjee Institute of Management Studies", "SIBM Pune": "Symbiosis Institute of Business Management", "SCMHRD Pune": "Symbiosis Centre for Management and Human Resource Development", "IIM Mumbai": "formerly NITIE", "IMT Ghaziabad": "Institute of Management Technology", "Great Lakes": "Institute of Management, Chennai and Gurgaon", "JBIMS Mumbai": "Jamnalal Bajaj Institute of Management Studies", "MICA Ahmedabad": "formerly Mudra Institute of Communications", "TISS Mumbai": "Tata Institute of Social Sciences", "TAPMI Manipal": "T. A. Pai Management Institute", "XIM University, Bhubaneswar": "formerly XIMB", "IMI New Delhi": "International Management Institute", "IIFT Delhi": "Indian Institute of Foreign Trade", "Goa Institute of Management": "GIM", "DFS, Delhi University": "Department of Financial Studies", "DBE, Delhi University": "Department of Business Economics", "SIMSREE Mumbai": "Sydenham Institute of Management Studies", "UBS, Panjab University": "University Business School, Chandigarh", "EDII Ahmedabad": "Entrepreneurship Development Institute of India", "PUMBA Pune": "Savitribai Phule Pune University", "IRMA Anand": "Institute of Rural Management", "Delhi Technological University": "DTU", "O.P. Jindal Global University": "JGU, Sonipat", "BHU, Varanasi": "Banaras Hindu University", "XISS Ranchi": "Xavier Institute of Social Service" };
  const pc = (n) => Math.round(n) + "%", bar = (c) => `<span class="lg-bar" aria-hidden="true"><i style="left:${c.low}%;width:${Math.max(c.high - c.low, 1)}%"></i><b style="left:${c.share}%"></b></span>`;
  const row = (c) => `<tr id="${slug(c.name)}"><td class="r">${c.rank}</td><th scope="row">${esc(c.name)}${AKA[c.name] ? `<span>${esc(AKA[c.name])}</span>` : ""}</th><td class="n" data-l="Named in">${c.answers} of ${N}</td><td class="lg-r" data-l="Likely range">${bar(c)}${Math.round(c.low)} to ${pc(c.high)}</td>${[["chatgpt", "ChatGPT"], ["gemini", "Gemini"], ["aimode", "AI Mode"], ["copilot", "Copilot"]].map(([t, n]) => `<td class="n" data-l="${n}">${pc(c.tools[t])}</td>`).join("")}</tr>`;
  const top = (q) => { const s = [...C].sort((a, b) => b.questions[q] - a.questions[q]), cut = s[4].questions[q]; return s.filter((c) => c.questions[q] >= cut); };
  const priv = X.questions.findIndex((q) => /private/.test(q)), rest = [...C].map((c) => [c.name, c.answers - c.questions[priv]]).sort((a, b) => b[1] - a[1]);
  const q90 = X.questions.findIndex((q) => /percentile/.test(q)), jam = C.find((c) => c.name === "IIM Jammu"), jgu = C.find((c) => c.name.startsWith("O.P. Jindal")), S = X.sources;
  if (jam.questions[q90] !== per || jam.answers !== per) throw new Error("league: rewrite the line about IIM Jammu");
  const T = { DAYS: `${day(X.collected[0], { day: "numeric" })} to ${day(X.collected[1], { day: "numeric", month: "long", year: "numeric" })}`, ISO: X.collected[1], ANSWERS: N, EACH: N / X.tools.length, COLLEGES: C.length, HALF: C.filter((c) => c.answers >= N / 2).length, ONCE: C.filter((c) => c.answers === 1).length, PER: Math.round(X.perAnswer), OVERLAP: X.overlapAll,
    NOPRIV: list(rest.slice(0, 3).map((r) => r[0])), JGU: `number ${jgu.rank}, named in ${jgu.answers} answers`, PRIVGAP: `IIM Jammu was in all ${per} answers about a 90 percentile in CAT and in none of the other ${N - per}.`,
    SRCONE: esc(S[0].site), SRCN: S[0].answers, WITHSRC: X.withSources, SRCNEXT: list(S.slice(1, 4).map((s) => `${esc(s.site)} (${s.answers})`)),
    QUESTIONS: X.questions.map((q, i) => `<div><dt>${esc(q)}</dt><dd>${top(i).map((c) => `${esc(c.name)}&nbsp;<b>${c.questions[i]}</b>`).join(", ")}</dd></div>`).join("\n"), ROWS: C.map(row).join("\n") };
  const page = fs.readFileSync("data/league.template.txt", "utf8").replace(/\{\{([A-Z]+)\}\}/g, (_, k) => { if (!(k in T)) throw new Error("league: no value for " + k); return T[k]; });
  fs.writeFileSync("league.html", restamp(dress(page, "tool")));
}
for (const f of ["tools.html", "students.html", "about-me.html", "recommend.html", "geo-check.html", "geo-track.html", "geo-tests.html"]) fs.writeFileSync(f, restamp(dress(fs.readFileSync(f, "utf8"), f === "tools.html" ? "tools" : f === "recommend.html" ? "" : "tool")));

// ---------- blog.html, blog/<post>.html and feed.xml: written on the admin page, kept in content/site.json ----------
const POST = require("./js/post.js");
const posts = (D.posts || []).filter((p) => p && !p.draft && p.title && p.body).map((p) => ({ ...p, slug: /^[a-z0-9-]+$/.test(p.slug || "") ? p.slug : POST.slug(p.title) || String(p.id || "post").replace(/[^a-z0-9]/g, "") })).sort((x, y) => String(y.date).localeCompare(String(x.date)));
{
  const pic = (p) => (/^assets\/uploads\/[\w.-]+$/.test(p || "") ? p : ""), day = (d) => { const t = new Date(d + "T00:00:00Z"); return isNaN(t) ? "" : t.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); };
  const sum = (p) => { const first = String(p.body).split(/\n{2,}/).find((s) => /^[^#>!\-*\d\s]/.test(s.trim())), t = p.summary || POST.plain(first || p.body); return t.length > 170 ? t.slice(0, 167).replace(/\s+\S*$/, "") + "…" : t; }, mins = (p) => Math.max(1, Math.round(POST.words(p.body) / 220));
  const top = (title, desc, path, image, extra = "", cur = "blog") => `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'" />
<meta name="theme-color" content="#03071e" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<meta name="author" content="${esc(P.name)}" />
<link rel="canonical" href="${esc(abs(path))}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${esc(abs(path))}" />
<meta property="og:image" content="${esc(abs(image || "assets/og.png"))}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="alternate" type="application/rss+xml" title="${esc(P.name)}" href="/feed.xml" />
<link rel="icon" type="image/png" href="/assets/favicon-64.png" />
<link rel="stylesheet" href="/css/site.css" />
<script src="/js/boot.js?v=438"></script>
<link rel="stylesheet" href="/css/geo-check.css?v=7" />
<link rel="stylesheet" href="/css/blog.css" />
${extra}</head>
<body>
${siteHead(cur, "/")}
<main>
`, end = `</main>
${siteFoot("/")}
<script src="/js/guard.js"></script>
</body>
</html>
`;
  const seen = new Set(); for (const p of posts) { let s = p.slug, n = 2; while (seen.has(s)) s = `${p.slug}-${n++}`; seen.add(p.slug = s); }
  fs.writeFileSync("blog.html", restamp(top(`Blog | ${P.name}`, `What ${P.name} is thinking about: business, work and whatever he is curious about.`, "blog.html") + `<section class="top"><h1>Blog</h1><p class="lead">What I'm thinking about, whenever something is worth writing down.</p></section>
${posts.length ? `<ul class="posts">\n${posts.map((p) => `<li><a href="/blog/${p.slug}.html"><div><time datetime="${esc(p.date)}">${day(p.date)}</time><h2>${esc(p.title)}</h2><p>${esc(sum(p))}</p></div>${pic(p.image) ? `<img src="/${pic(p.image)}" alt="" loading="lazy" />` : ""}</a></li>`).join("\n")}\n</ul>` : `<p class="empty">The first post isn't up yet. Until then, <a href="/#work">see what I've worked on</a>.</p>`}
` + end));
  fs.rmSync("blog", { recursive: true, force: true }); if (posts.length) fs.mkdirSync("blog");
  posts.forEach((p, i) => {
    const path = `blog/${p.slug}.html`, ld = { "@context": "https://schema.org", "@type": "BlogPosting", headline: p.title, description: sum(p), datePublished: p.date, author: { "@type": "Person", "@id": abs("#person"), name: P.name, url: base || undefined }, mainEntityOfPage: abs(path), image: pic(p.image) ? abs(pic(p.image)) : undefined, wordCount: POST.words(p.body) };
    const newer = posts[i - 1], older = posts[i + 1];
    fs.writeFileSync(path, restamp(top(`${p.title} | ${P.name}`, sum(p), path, pic(p.image), `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n`, "post") + `<article class="post">
<header><h1>${esc(p.title)}</h1><p class="by"><time datetime="${esc(p.date)}">${day(p.date)}</time>, ${mins(p)} minute read</p></header>
${pic(p.image) ? `<img class="cover" src="/${pic(p.image)}" alt="${esc(p.alt || "")}" />\n` : ""}<div class="words">
${POST.render(p.body)}
</div>
</article>
<footer class="after"><p>Written by <a href="/">${esc(P.name)}</a>. Disagree, or have something to add? <a href="mailto:${esc(P.email)}?subject=${encodeURIComponent(p.title)}">Write to me</a>.</p>
<nav aria-label="Posts">${older ? `<a href="/blog/${older.slug}.html">Older: ${esc(older.title)}</a>` : ""}${newer ? `<a href="/blog/${newer.slug}.html">Newer: ${esc(newer.title)}</a>` : ""}<a href="/blog.html">All posts</a></nav></footer>
` + end));
  });
  fs.writeFileSync("feed.xml", `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${esc(P.name)}</title><link>${esc(abs("blog.html"))}</link><description>Blog posts by ${esc(P.name)}</description>
${posts.slice(0, 20).map((p) => `<item><title>${esc(p.title)}</title><link>${esc(abs(`blog/${p.slug}.html`))}</link><guid>${esc(abs(`blog/${p.slug}.html`))}</guid><pubDate>${new Date(p.date + "T00:00:00Z").toUTCString()}</pubDate><description>${esc(sum(p))}</description></item>`).join("\n")}
</channel></rss>
`);
  // links to the blog appear by themselves once there is something to read
  const LINK = hasBlog ? `<a href="blog.html">Blog</a>` : "";
  let h = swap(fs.readFileSync("index.html", "utf8"), "BLOGNAV", LINK);
  h = swap(h, "BLOG", posts.length ? `<section class="sec wrap" id="blog" data-page="home"><header class="sec-head"><p class="kicker">Blog</p><h2>Latest posts.</h2><p class="sub"><a href="blog.html">All posts</a></p></header><ul class="lately">${posts.slice(0, 3).map((p) => `<li><a href="blog/${p.slug}.html"><time datetime="${esc(p.date)}">${day(p.date)}</time><h3>${esc(p.title)}</h3><p>${esc(sum(p))}</p></a></li>`).join("")}</ul></section>` : "");
  fs.writeFileSync("index.html", restamp(h));
}

// ---------- sitemap.xml (needs the live domain) ----------
if (base) {
  fs.writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${base}/</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/profile.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/press.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/geo-check.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/geo-track.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/geo-tests.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/ai-index.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/league.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/tools.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/students.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/about-me.html</loc><lastmod>${iso}</lastmod></url>
  <url><loc>${base}/blog.html</loc><lastmod>${posts.length ? posts[0].date : iso}</lastmod></url>
${posts.map((p) => `  <url><loc>${base}/blog/${p.slug}.html</loc><lastmod>${p.date}</lastmod></url>\n`).join("")}  <url><loc>${base}/llms.txt</loc><lastmod>${iso}</lastmod></url>
</urlset>
`);
}
console.log(`Built profile.html, press.html, 404.html, share pages, llms.txt, css/style.min.css, index.html${base ? ", sitemap.xml" : " (set siteUrl in data.js to add sitemap + absolute URLs)"}: ${iso}`);
