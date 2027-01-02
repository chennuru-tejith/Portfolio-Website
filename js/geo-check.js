// GEO Check page: sends the address to /api/geo-check and draws the report.
// Everything that comes from the checked website is added as text, never as HTML.
(function () {
  const $ = (id) => document.getElementById(id);
  const form = $("form"), report = $("report"), msg = $("msg"), button = form.querySelector("button"), fields = [$("url"), $("r1"), $("r2")];
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) k === "style" ? (n.style.cssText = v) : k === "class" ? (n.className = v) : k.startsWith("on") ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v);
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== ""));
    return n;
  };
  const say = (text, bad) => { msg.textContent = text; msg.classList.toggle("err", !!bad); };
  const fmt = (n) => String(Math.round(n * 10) / 10);
  const word = { pass: "In place", partial: "Partly", fail: "Missing" };
  const marks = ["Absent", "Partly present", "Fully present"], tone = ["fail", "partial", "pass"];
  const gateWord = { open: "Open", check: "Check this", blocked: "Priority Zero" }, gateTone = { open: "pass", check: "partial", blocked: "fail" };
  const flagWord = { possible: "Possible", clear: "Not spotted", present: "Found", absent: "Not found" };
  const sureWord = { sure: "Reliable: read directly from the page", fair: "Fairly reliable: counted by a rule", rough: "Rough guess: check this one yourself", you: "Only you can judge this" };
  const accessLine = { open: "Open to AI search", check: "Access needs a check", blocked: "Fix access first" };
  // The checks, worded as jobs to do
  const TODO = { A1: "Let AI search crawlers in", A2: "Put your key content in the HTML", B1: "Describe yourself the same way everywhere", C1: "Answer the questions people ask", C2: "Say what it is in the first sentence", C3: "State your key figures plainly", C4: "Show a recent update date", C5: "Add quotations, statistics and sources", indexable: "Let search engines list the page", https: "Turn on HTTPS", sitemap: "Add a sitemap", canonical: "Set the main address", title: "Improve the page title", description: "Improve the description", h1: "Use one clear main heading", headings: "Add section headings", mobile: "Set the page up for phones", alt: "Describe the images", internal: "Link to more of your own pages", share: "Add a share title and image", lang: "State the language" };

  async function ask(address, html) {
    let r;
    try { r = await (html ? fetch("/api/geo-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: address, html }) }) : fetch("/api/geo-check?url=" + encodeURIComponent(address))); } catch { throw new Error("The checker couldn't be reached. Check your connection and try again."); }
    const data = await r.json().catch(() => null);
    if (!data) throw new Error("The checker isn't answering right now. Try again in a moment.");
    if (!r.ok) throw Object.assign(new Error(data.error), { code: data.code });
    return data;
  }

  const meter = (value, max) => el("div", { class: "track", "aria-hidden": "true" }, el("i", { style: `width:${(value / max) * 100}%` }));
  const score = (n, max, label, extra) => el("div", { class: "score" }, el("span", { class: "num" }, String(n)), meter(n, max), el("span", {}, label), el("span", { class: "sub", style: "margin:0" }, extra));
  const table = (heads, rows, cls) => el("div", { class: "scroll" }, el("table", cls ? { class: cls } : {}, el("thead", {}, el("tr", {}, heads.map((h) => el("th", { scope: "col" }, h)))), el("tbody", {}, rows)));

  function ranking(all) {
    // A site that fails the access gate ranks below every site that passes it
    const level = (d) => (d.access === "blocked" ? 0 : 1);
    const above = (a, b) => level(a) - level(b) || a.readiness.score - b.readiness.score || a.seo - b.seo;
    const rows = [...all].sort((a, b) => above(b, a)), place = (d) => 1 + rows.filter((x) => above(x, d) > 0).length;
    return [el("h2", {}, "How they rank"), el("p", { class: "sub" }, "By access, then readiness, then SEO. This is not their position in Google or in AI answers."),
      table(["Rank", "Website", "Access", "Readiness", "SEO"], rows.map((d) => el("tr", d === all[0] ? { class: "me" } : {}, el("td", {}, String(place(d))), el("th", { scope: "row" }, d.host), el("td", { class: gateTone[d.access] }, gateWord[d.access]), el("td", {}, `${d.readiness.score} of ${d.readiness.max}`), el("td", {}, String(d.seo)))), "rank")];
  }

  function draw(all) {
    const d = all[0], own = {}; // own: scores the visitor gives or corrects
    const zero = d.gate.filter((x) => x.state !== "open"), gaps = d.items.filter((x) => x.auto && x.score < 2).sort((a, b) => a.score - b.score);
    const basics = d.checks.filter((c) => c.status !== "pass").sort((a, b) => b.weight - b.points - (a.weight - a.points));
    const value = (x) => (x.id in own ? own[x.id] : x.score); // null while nobody has scored it
    const total = () => { const v = d.items.map(value).filter((x) => x !== null); return { score: v.reduce((s, x) => s + x, 0), max: v.length * 2 }; };
    const jobs = [...zero.map((x) => [x.state === "blocked" ? "Priority Zero" : "Access", x]), ...gaps.map((x) => [x.id, x]), ...basics.map((x) => ["SEO", x])];
    const plain = () => `GEO Check: ${d.host}\nAccess: ${accessLine[d.access]}. GEO-CER readiness: ${total().score} of ${total().max}. SEO basics: ${d.seo} of 100.\nChecked ${d.url} on ${new Date(d.checkedAt).toLocaleDateString("en-GB")}\n\n` + (jobs.length ? jobs.map(([tag, x], i) => `${i + 1}. [${tag}] ${TODO[x.id] || x.name}\n   ${x.found}\n   Fix: ${x.fix}${x.code ? "\n\n" + x.code.replace(/^/gm, "   ") : ""}`).join("\n\n") : "No gaps found.");
    const copy = el("button", { type: "button", class: "btn quiet", onclick: async () => { try { await navigator.clipboard.writeText(plain()); copy.textContent = "Copied"; } catch { copy.textContent = "Copying isn't allowed here"; } setTimeout(() => (copy.textContent = "Copy the fix list"), 2500); } }, "Copy the fix list");
    const job = (tag, x) => el("li", {}, el("b", {}, TODO[x.id] || x.name), el("span", { class: "gain" }, tag), el("p", {}, x.found), el("p", {}, x.fix), x.code ? el("pre", { tabindex: "0" }, x.code) : "");
    const list = (rows) => el("ol", { class: "fixes" }, rows);

    const ready = el("div", { "aria-live": "polite" }), meaning = el("div", { class: "meaning" });
    const drawReady = () => {
      const t = total(), n = Object.keys(own).length, share = t.max ? t.score / t.max : 0, lost = d.items.filter((x) => value(x) !== null && value(x) < 2).sort((a, b) => value(a) - value(b));
      ready.replaceChildren(score(t.score, t.max, `GEO-CER readiness, out of ${t.max}`, n ? `Includes ${n === 1 ? "one score" : n + " scores"} you set` : "Two more items need you to score them"));
      const lead = share >= 0.8 ? "Most of what the rubric looks for is in place." : share >= 0.5 ? "Part of what the rubric looks for is in place, with clear gaps." : "Most of what the rubric looks for is missing from this page.";
      meaning.replaceChildren(el("h2", {}, share >= 0.8 ? "What this score means" : "Why the score is low"), el("p", {}, `${lead} ${lost.length ? `It has ${t.score} of ${t.max} points. The missing ${t.max - t.score === 1 ? "point is" : `${t.max - t.score} points are`} here:` : ""}`),
        lost.length ? el("ul", {}, lost.map((x) => el("li", {}, el("b", {}, `${TODO[x.id] || x.name} (${x.id}, ${value(x)} of 2). `), x.why))) : "",
        el("p", {}, "The score is about how this one page is written and built. It doesn't judge the business, the quality of the content or whether the facts are true, and a low score doesn't mean AI tools never cite you."),
        el("p", {}, "Think an item is wrong? The tool uses simple rules and can miss things. Change that score in the item-by-item list below and the total updates."));
    };
    drawReady();
    const mark = (x) => {
      const start = x.auto ? String(x.score) : "";
      const pick = el("select", { class: x.auto ? tone[x.score] : "", "aria-label": `Score for ${x.id}, ${x.name}`, onchange: () => { if (pick.value === start) delete own[x.id]; else own[x.id] = +pick.value; pick.className = pick.value === "" ? "" : tone[+pick.value]; drawReady(); } }, x.auto ? "" : el("option", { value: "" }, "Score it yourself"), marks.map((m, i) => el("option", { value: String(i) }, `${i}, ${m.toLowerCase()}`)));
      pick.value = start;
      return pick;
    };
    const row = (x, result, how) => el("div", { class: "row" }, el("div", { class: "head" }, el("b", {}, `${x.id}. ${x.name}`), el("span", { class: "grade" }, `Grade ${x.grade}`), result), el("p", {}, x.found), how ? el("p", { class: "how" }, `${sureWord[x.sure]}. ${how}`) : "");
    const layer = (title, l) => [el("h3", {}, title), d.items.filter((x) => x.id[0] === l).map((x) => row(x, mark(x), x.how))];
    const seoGroup = (g, title) => [el("h3", {}, title), el("div", { class: "checks" }, d.checks.filter((x) => x.group === g).map((x) => el("details", {}, el("summary", {}, el("span", {}, x.name), el("span", { class: x.status }, word[x.status]), el("span", { class: "pts" }, `${fmt(x.points)} / ${x.weight}`)), el("div", { class: "in" }, el("p", {}, x.found), el("p", {}, x.why), x.fix ? el("p", {}, "Fix: " + x.fix) : ""))))];
    const todo = zero.length + gaps.length;

    report.replaceChildren(...[
      el("h2", { class: "site" }, d.host),
      el("p", { class: "sub" }, `${d.title ? d.title + ". " : ""}${d.facts.words.toLocaleString("en-GB")} words readable without JavaScript.`),
      el("p", { class: "gate " + gateTone[d.access] }, accessLine[d.access]),
      d.access === "blocked" ? el("p", { class: "sub" }, "AI search can't use what it can't reach, so the readiness score only matters once this is fixed.") : [],
      el("div", { class: "scores" }, ready, score(d.seo, 100, "SEO basics, out of 100", "Separate from the rubric")),
      meaning,
      d.notes.map((n) => el("p", { class: "note" }, n)),
      el("div", { class: "actions" }, copy, el("button", { type: "button", class: "btn quiet", onclick: () => { report.querySelectorAll("details").forEach((x) => (x.open = true)); window.print(); } }, "Print or save as PDF")),
      all.length > 1 ? ranking(all) : [],
      el("h2", {}, todo ? "Fix these first" : "No readiness gaps found"),
      el("p", { class: "sub" }, todo ? "Access comes first, then the rubric items with the lowest scores." : "The page meets every item this tool can check."),
      list([...zero.map((x) => job(x.state === "blocked" ? "Priority Zero" : "Access", x)), ...gaps.map((x) => job(`${x.id}, scores ${x.score} of 2`, x))]),
      basics.length ? [el("h3", {}, "Then the SEO basics"), list(basics.slice(0, 3).map((x) => job(`SEO, up to +${fmt(x.weight - x.points)}`, x)))] : [],
      el("h2", {}, "The rubric, item by item"), el("p", { class: "sub" }, "Grade D is documented by the platforms, O was observed in the study, and C comes from a controlled or large study. The smaller text says how far to trust each score and how the tool decided. You can change any of them."),
      el("h3", {}, "Access (a gate, not a score)"), d.gate.map((x) => row(x, el("span", { class: gateTone[x.state] }, gateWord[x.state]))),
      layer("Entity", "B"), layer("Passage", "C"),
      el("h2", {}, "What AI tools say they want"), el("p", { class: "sub" }, "The tools state these preferences, but most rest only on their own word. They are listed for you to check and never change the score."),
      table(["Item", "Result", "What was found"], d.risks.map((x) => el("tr", {}, el("th", { scope: "row" }, `${x.id}. ${x.name}`), el("td", { class: x.flag === "possible" ? "partial" : "" }, flagWord[x.flag]), el("td", {}, x.found)))),
      el("h2", {}, "Which AI crawlers may read it"), el("p", { class: "sub" }, "According to robots.txt. A firewall can still block a crawler that robots.txt allows."),
      table(["Crawler", "Used for", "Access"], d.bots.map((b) => el("tr", {}, el("th", { scope: "row" }, b.name), el("td", {}, b.who), el("td", { class: b.allowed === null ? "partial" : b.allowed ? "pass" : b.use === "training" ? "partial" : "fail" }, b.allowed === null ? "Unknown" : b.allowed ? "Allowed" : "Blocked")))),
      el("p", { class: "sub", style: "margin-top:12px" }, "Blocking the last three doesn't affect the result."),
      el("h2", {}, "SEO basics"), seoGroup("Index", "Can search engines list it?"), seoGroup("Page", "Is the page in order?"),
      el("h2", {}, "Useful to know"), el("p", { class: "sub" }, "Not in the rubric and not scored."), d.extras.map((x) => el("p", {}, el("b", {}, x.name + ". "), x.found)),
      el("h2", {}, "What to do next"), el("p", {}, "This report covers the page. It can't show whether AI tools cite you. One check of the AI tools isn't enough either, because the sources they show change from run to run."), el("p", {}, el("a", { class: "btn quiet link", href: "geo-track.html?site=" + encodeURIComponent(d.host) }, "Track your AI citations")),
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
    const [mine, ...others] = await Promise.allSettled([ask(main, $("html").value.trim()), ...rivals.map((x) => ask(x))]);
    busy = false; button.disabled = false;
    if (mine.status === "rejected") { if (mine.reason.code === "refused") $("paste").open = true; fields[0].setAttribute("aria-invalid", "true"); return say(mine.reason.message, true); }
    const missed = others.map((o, i) => (o.status === "rejected" ? `${rivals[i]} was left out. ${o.reason.message}` : "")).filter(Boolean);
    say(missed.join(" "), missed.length > 0);
    draw([mine.value, ...others.filter((o) => o.status === "fulfilled").map((o) => o.value)]);
    try { history.replaceState(null, "", "?url=" + encodeURIComponent(main)); } catch {}
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); go(); });
  if (new URLSearchParams(location.search).has("compare")) { $("rivals").open = true; fields[0].focus(); }
  const shared = new URLSearchParams(location.search).get("url");
  if (shared) { fields[0].value = shared.slice(0, 500); go(); }
})();
