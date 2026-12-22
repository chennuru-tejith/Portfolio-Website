// GEO Check page: sends the address to /api/geo-check and draws the report.
// Everything that comes from the checked website is added as text, never as HTML.
(function () {
  const $ = (id) => document.getElementById(id);
  const form = $("form"), report = $("report"), msg = $("msg"), button = form.querySelector("button"), fields = [$("url"), $("r1"), $("r2")];
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) k === "class" ? (n.className = v) : k.startsWith("on") ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v);
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== ""));
    return n;
  };
  const say = (text, bad) => { msg.textContent = text; msg.classList.toggle("err", !!bad); };
  const word = { pass: "In place", partial: "Partly", fail: "Missing" };
  const verdict = (n) => (n >= 80 ? "Strong" : n >= 60 ? "Good base, clear gaps" : n >= 40 ? "Patchy" : "Hard to find or cite");
  const fmt = (n) => String(Math.round(n * 10) / 10);
  // The same checks, worded as jobs to do
  const TODO = { "ai-access": "Let AI search crawlers in", "raw-text": "Put more text in the HTML", snippets: "Allow the page to be quoted", schema: "Describe the page with structured data", entity: "Link to your official profiles", definition: "Say plainly what it is", questions: "Answer real questions", numbers: "Give specific numbers", sources: "Link to your sources", fresh: "Show a recent update date", quotes: "Quote a real person", author: "Name who is behind it", llms: "Add an llms.txt summary", indexable: "Let search engines list the page", https: "Turn on HTTPS", sitemap: "Add a sitemap", canonical: "Set the main address", title: "Improve the page title", description: "Improve the description", h1: "Use one clear main heading", headings: "Add section headings", mobile: "Set the page up for phones", alt: "Describe the images", internal: "Link to more of your own pages", share: "Add a share title and image", lang: "State the language" };
  // What fixing a check adds to the overall score (GEO counts 60%, SEO 40%)
  const gain = (c) => (c.weight - c.points) * (c.kind === "geo" ? 0.6 : 0.4);

  async function ask(address) {
    let r;
    try { r = await fetch("/api/geo-check?url=" + encodeURIComponent(address)); } catch { throw new Error("The checker couldn't be reached. Check your connection and try again."); }
    const data = await r.json().catch(() => null);
    if (!data) throw new Error("The checker isn't answering right now. Try again in a moment.");
    if (!r.ok) throw new Error(data.error);
    return data;
  }

  const score = (label, n, extra) => el("div", { class: "score" }, el("span", { class: "num" }, String(n)), el("div", { class: "track", "aria-hidden": "true" }, el("i", { style: `width:${n}%` })), el("span", {}, `${label}, out of 100`), extra ? el("span", { class: "sub", style: "margin:0" }, extra) : "");

  function ranking(all) {
    const rows = [...all].sort((a, b) => b.scores.overall - a.scores.overall || b.scores.geo - a.scores.geo);
    const place = (d) => 1 + rows.filter((x) => x.scores.overall > d.scores.overall).length;
    return [el("h2", {}, "How they rank"), el("p", { class: "sub" }, "Ranked by this tool's overall score, not by position in Google or AI answers."),
      el("div", { class: "scroll" }, el("table", { class: "rank" }, el("thead", {}, el("tr", {}, ["Rank", "Website", "Overall", "GEO", "SEO"].map((h) => el("th", { scope: "col" }, h)))),
        el("tbody", {}, rows.map((d) => el("tr", d === all[0] ? { class: "me" } : {}, el("td", {}, String(place(d))), el("th", { scope: "row" }, d.host), ["overall", "geo", "seo"].map((k) => el("td", {}, String(d.scores[k]))))))))];
  }

  function draw(all) {
    const d = all[0], gaps = d.checks.filter((c) => c.status !== "pass").sort((a, b) => gain(b) - gain(a)), first = gaps.slice(0, 6);
    const plain = () => `GEO Check: ${d.host}\nOverall ${d.scores.overall}, GEO ${d.scores.geo}, SEO ${d.scores.seo} (out of 100)\nChecked ${d.url} on ${new Date(d.checkedAt).toLocaleDateString("en-GB")}\n\n` + (gaps.length ? gaps.map((c, i) => `${i + 1}. ${TODO[c.id] || c.name} (${c.kind.toUpperCase()}, ${word[c.status].toLowerCase()})\n   ${c.found}\n   Fix: ${c.fix}${c.code ? "\n\n" + c.code.replace(/^/gm, "   ") : ""}`).join("\n\n") : "No gaps found.");
    const copy = el("button", { type: "button", class: "btn quiet", onclick: async () => { try { await navigator.clipboard.writeText(plain()); copy.textContent = "Copied"; } catch { copy.textContent = "Copying isn't allowed here"; } setTimeout(() => (copy.textContent = "Copy the fix list"), 2500); } }, "Copy the fix list");
    const group = (kind, g, title) => { const list = d.checks.filter((c) => c.kind === kind && c.group === g); return [el("h3", {}, `${title}: ${fmt(list.reduce((s, c) => s + c.points, 0))} of ${list.reduce((s, c) => s + c.weight, 0)} points`), el("div", { class: "checks" }, list.map((c) => el("details", {}, el("summary", {}, el("span", {}, c.name), el("span", { class: c.status }, word[c.status]), el("span", { class: "pts" }, `${fmt(c.points)} / ${c.weight}`)), el("div", { class: "in" }, el("p", {}, c.found), el("p", {}, c.why), c.fix ? el("p", {}, "Fix: " + c.fix) : ""))))]; };
    report.replaceChildren(...[
      el("h2", { class: "site" }, d.host),
      el("p", { class: "sub" }, `${d.title ? d.title + ". " : ""}${d.facts.words.toLocaleString("en-GB")} words readable without JavaScript.`),
      el("div", { class: "scores" }, score("Overall", d.scores.overall, verdict(d.scores.overall)), score("GEO", d.scores.geo), score("SEO", d.scores.seo)),
      d.notes.map((n) => el("p", { class: "note" }, n)),
      el("div", { class: "actions" }, copy, el("button", { type: "button", class: "btn quiet", onclick: () => { report.querySelectorAll("details").forEach((x) => (x.open = true)); window.print(); } }, "Print or save as PDF")),
      all.length > 1 ? ranking(all) : [],
      el("h2", {}, first.length ? "Fix these first" : "No gaps found"),
      el("p", { class: "sub" }, first.length ? "In order of how much each one adds to the overall score." : "Every check passed. The next step is to ask the assistants about this site and see what they say."),
      el("ol", { class: "fixes" }, first.map((c) => el("li", {}, el("b", {}, TODO[c.id] || c.name), el("span", { class: "gain" }, `${c.kind.toUpperCase()}, up to +${fmt(Math.max(gain(c), 0.1))}`), el("p", {}, c.found), el("p", {}, c.fix), c.code ? el("pre", { tabindex: "0" }, c.code) : ""))),
      el("h2", {}, "Which AI crawlers may read it"), el("p", { class: "sub" }, "According to robots.txt. A firewall can still block a crawler that robots.txt allows."),
      el("div", { class: "scroll" }, el("table", {}, el("thead", {}, el("tr", {}, ["Crawler", "Used for", "Access"].map((h) => el("th", { scope: "col" }, h)))), el("tbody", {}, d.bots.map((b) => el("tr", {}, el("th", { scope: "row" }, b.name), el("td", {}, b.who), el("td", { class: b.allowed === null ? "partial" : b.allowed ? "pass" : b.use === "training" ? "partial" : "fail" }, b.allowed === null ? "Unknown" : b.allowed ? "Allowed" : "Blocked")))))),
      el("p", { class: "sub", style: "margin-top:12px" }, "Blocking the three training crawlers doesn't lower the score."),
      el("h2", {}, "Every check"),
      group("geo", "Reach", "GEO, reach"), group("geo", "Understand", "GEO, understand"), group("geo", "Cite", "GEO, cite"), group("seo", "Index", "SEO, index"), group("seo", "Page", "SEO, page"),
    ].flat(3));
    report.hidden = false; report.focus({ preventScroll: true }); report.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  let busy = false;
  async function go() {
    if (busy) return;
    const list = fields.map((f) => f.value.trim()); const main = list[0], rivals = [...new Set(list.slice(1).filter((x) => x && x !== main))];
    fields.forEach((f) => f.removeAttribute("aria-invalid"));
    if (!main) { fields[0].setAttribute("aria-invalid", "true"); fields[0].focus(); return say("Enter a website address, such as example.com.", true); }
    busy = true; button.disabled = true; report.hidden = true; say(rivals.length ? `Reading ${rivals.length + 1} websites. This can take a few seconds.` : `Reading ${main}. This can take a few seconds.`);
    const [mine, ...others] = await Promise.allSettled([main, ...rivals].map(ask));
    busy = false; button.disabled = false;
    if (mine.status === "rejected") { fields[0].setAttribute("aria-invalid", "true"); return say(mine.reason.message, true); }
    const missed = others.map((o, i) => (o.status === "rejected" ? `${rivals[i]} was left out. ${o.reason.message}` : "")).filter(Boolean);
    say(missed.join(" "), missed.length > 0);
    draw([mine.value, ...others.filter((o) => o.status === "fulfilled").map((o) => o.value)]);
    try { history.replaceState(null, "", "?url=" + encodeURIComponent(main)); } catch {}
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); go(); });
  const shared = new URLSearchParams(location.search).get("url");
  if (shared) { fields[0].value = shared.slice(0, 500); go(); }
})();
