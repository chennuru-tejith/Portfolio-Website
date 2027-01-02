// "What does the internet say about me?" Answers stay in this browser. Only a page's link and the typed facts are sent to /api/about-me.
(function () {
  const $ = (id) => document.getElementById(id), KEY = "tejith-about-me-v1", TOOLS = ["ChatGPT", "Gemini", "Copilot", "Perplexity"], FACTS = { name: "Name", role: "Role", org: "College or company", city: "City" };
  const MARKS = { "": "Not asked", right: "Right", partly: "Partly right", wrong: "Wrong", missing: "Didn't know me" };
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) k === "style" ? (n.style.cssText = v) : k.startsWith("on") ? n.addEventListener(k.slice(2), v) : v === true ? n.setAttribute(k, "") : v !== false && v != null && n.setAttribute(k, v); n.append(...kids.flat().filter((x) => x != null && x !== "")); return n; };
  const blank = () => ({ facts: {}, links: ["", ""], own: false, pages: [], marks: {} });
  let d = blank(), busy = false;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.facts && Array.isArray(s.links) && Array.isArray(s.pages) && s.marks) d = { ...d, ...s }; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
  // links that open an AI tool with the question ready. Gemini has no such link, so every click copies the question as well
  const OPEN = { ChatGPT: "https://chatgpt.com/?q=", Gemini: "https://gemini.google.com/app", Copilot: "https://copilot.microsoft.com/?q=", Perplexity: "https://www.perplexity.ai/search?q=" };
  const to = (t, q) => OPEN[t] + (t === "Gemini" ? "" : encodeURIComponent(q));
  const say1 = (t) => { $("msg1").textContent = t; $("msg1").className = "msg" + (t ? " err" : ""); };
  const say = (t, bad) => { $("msg").textContent = t; $("msg").className = "msg" + (bad ? " err" : ""); };
  const val = (k) => (d.facts[k] || "").trim();
  async function copy(text, b, label) { try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Copying isn't allowed here"; } setTimeout(() => (b.textContent = label), 2200); }

  // ---------- step 1 ----------
  for (const k of Object.keys(FACTS)) { $(k).value = d.facts[k] || ""; $(k).addEventListener("input", () => { d.facts[k] = $(k).value; $(k).removeAttribute("aria-invalid"); say1(""); save(); asks(); result(); if (d.pages.some((p) => !p.error)) say("You changed your details. Check your pages again to update the result."); }); }
  $("own").checked = !!d.own; $("own").addEventListener("change", () => { d.own = $("own").checked; save(); });
  function links() {
    $("links").replaceChildren(...d.links.map((v, i) => {
      const inp = el("input", { type: "text", inputmode: "url", autocapitalize: "none", spellcheck: "false", maxlength: 500, "aria-label": `Link ${i + 1}`, placeholder: ["yourname.com", "github.com/yourname"][i] || "" }); inp.value = v;
      inp.addEventListener("input", () => { d.links[i] = inp.value; save(); });
      return el("div", { class: "lk" }, inp, el("button", { type: "button", class: "del", "aria-label": `Remove link ${i + 1}`, disabled: d.links.length < 2, onclick: () => { d.links.splice(i, 1); save(); links(); $("more").focus(); } }, "Remove"));
    }));
    $("more").hidden = d.links.length >= 6;
  }
  $("more").addEventListener("click", () => { d.links.push(""); save(); links(); $("links").lastChild.querySelector("input").focus(); });

  $("form").addEventListener("submit", async (e) => {
    e.preventDefault(); if (busy) return;
    const list = [...new Set(d.links.map((x) => x.trim()).filter(Boolean))];
    if (!val("name")) { $("name").setAttribute("aria-invalid", "true"); $("name").focus(); say1("Enter your name first."); return say("Enter your name at the top first.", true); }
    if (!val("role") && !val("org")) { $("role").focus(); say1("Add your role or your college or company, so there's something to compare."); return say("Add your role or your college or company, so there's something to compare.", true); }
    if (!list.length) { $("links").querySelector("input").focus(); return say("Add at least one link to a page of yours.", true); }
    if (!d.own) { $("own").focus(); return say("Tick the box to confirm these pages are yours to check.", true); }
    busy = true; $("go").disabled = true; say(`Reading ${list.length === 1 ? "one page" : list.length + " pages"}. This can take a few seconds.`);
    const old = d.pages;
    d.pages = await Promise.all(list.map(async (url) => {
      const before = old.find((p) => p.url === url), hand = before && before.hand;
      try {
        const r = await fetch("/api/about-me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: val("name"), role: val("role"), org: val("org"), city: val("city"), url, others: list.filter((x) => x !== url) }) });
        const x = await r.json(); return r.ok ? { url, ...x, url, readable: x.readable } : { url, error: x.error || "The page couldn't be read.", code: x.code, hand };
      } catch { return { url, error: "The checker couldn't be reached. Check your connection and try again.", code: "network", hand }; }
    }));
    busy = false; $("go").disabled = false; save(); say(""); pages(); result(); $("pages").focus();
  });

  const word = { yes: ["pass", "Found"], partly: ["partial", "Written differently"], no: ["fail", "Not found"] };
  const HAND = { "": "Choose…", match: "Matches what I typed", old: "Out of date or different", none: "I don't have this page" };
  const byHand = (p) => p.error && p.code !== "bad_url" && p.code !== "private" && p.code !== "gone" && p.code !== "busy";
  const nice = (u) => u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
  function pages() {
    $("pages").replaceChildren(...d.pages.map((p, i) => {
      if (p.error) {
        const sel = el("select", { id: `h${i}`, onchange: () => { p.hand = sel.value; save(); result(); } }, Object.entries(HAND).map(([v, t]) => el("option", { value: v }, t))); sel.value = p.hand || "";
        return el("div", { class: "pg" }, el("h3", {}, nice(p.url)), el("p", {}, p.error), byHand(p) ? el("div", { class: "hand" }, el("label", { for: `h${i}` }, "What does it say?"), sel) : "");
      }
      return el("div", { class: "pg" }, el("h3", {}, nice(p.url)), p.readable ? el("ul", { class: "has" }, Object.keys(FACTS).filter((k) => p.found[k]).map((k) => el("li", {}, FACTS[k] + ": ", el("span", { class: word[p.found[k]][0] }, word[p.found[k]][1])))) : el("p", {}, "Almost no text can be read here without running scripts, so AI tools may see an empty page."),
        p.aiBlocked ? el("p", {}, "Its robots.txt keeps out at least one AI search crawler.") : "");
    }));
  }

  // ---------- step 2 ----------
  const QUESTIONS = () => { const n = val("name") || "[your name]", at = val("org") || "[your college or company]"; return [`Who is ${n}?`, `Who is ${n} at ${at}?`, `What does ${n} do now, and where?`, `What has ${n} made, written or worked on?`, `Which web pages would you use to check who ${n} is?`]; };
  const areas = [], opens = [];
  function asks() {
    const qs = QUESTIONS();
    if (areas.length) return qs.forEach((q, i) => { areas[i].textContent = q; opens[i].forEach(([a, t]) => (a.href = to(t, q))); }); // keep the menus as they are while typing
    $("asks").replaceChildren(...qs.map((q, i) => {
      const b = el("b", {}, q); areas.push(b); opens.push([]); const c = el("button", { type: "button", class: "btn quiet", "aria-label": `Copy question ${i + 1}`, onclick: () => copy(b.textContent, c, "Copy") }, "Copy");
      return el("li", {}, el("div", { class: "q" }, b, c), el("div", { class: "four" }, TOOLS.map((t) => { const key = i + t, s = el("select", { id: "m" + key, style: "width:100%", onchange: () => { if (s.value) d.marks[key] = s.value; else delete d.marks[key]; save(); result(); } }, Object.entries(MARKS).map(([v, x]) => el("option", { value: v }, x))); s.value = d.marks[key] || ""; 
        const a = el("a", { class: "btn quiet go-ai", href: to(t, q), target: "_blank", rel: "noopener noreferrer", "aria-label": `Ask ${t} question ${i + 1}, opens in a new tab`, onclick: (e) => { if (!val("name")) { e.preventDefault(); $("name").setAttribute("aria-invalid", "true"); say1("Enter your name first, so the question is about you."); return $("name").focus(); } try { navigator.clipboard.writeText(b.textContent).catch(() => {}); } catch {} } }, `Ask ${t}`);
        opens[i].push([a, t]); return el("div", {}, a, el("label", { class: "sr", for: "m" + key }, `What ${t} said`), s); })));
    }));
  }

  // ---------- step 3 ----------
  function sums() {
    const ok = d.pages.filter((p) => !p.error && p.readable), cells = ok.flatMap((p) => Object.keys(FACTS).filter((k) => p.found[k]).map((k) => p.found[k]));
    const m = Object.values(d.marks), points = m.reduce((s, x) => s + (x === "right" ? 1 : x === "partly" ? 0.5 : 0), 0);
    const hand = d.pages.filter((p) => byHand(p) && p.hand);
    return { unread: d.pages.filter((p) => p.error).length, waiting: d.pages.filter((p) => byHand(p) && !p.hand).length, same: hand.filter((p) => p.hand === "match").length, ok, facts: cells.length, match: cells.filter((x) => x === "yes").length, asked: m.length, right: points, wrong: m.filter((x) => x === "wrong").length, missing: m.filter((x) => x === "missing").length };
  }
  function schema() {
    const own = d.pages.filter((p) => !(p.error && (p.hand === "none" || !byHand(p)))).map((p) => (/^https?:/i.test(p.url) ? p.url : "https://" + p.url)), o = { "@context": "https://schema.org", "@type": "Person", name: val("name") };
    if (val("role")) o.jobTitle = val("role"); if (val("org")) o.affiliation = { "@type": "Organization", name: val("org") }; if (val("city")) o.homeLocation = { "@type": "Place", name: val("city") }; if (own.length) o.sameAs = own;
    return `<script type="application/ld+json">\n${JSON.stringify(o, null, 2).replace(/</g, "\\u003c")}\n</script>`;
  }
  function fixes(s) {
    const out = [], on = (k, v) => s.ok.filter((p) => p.found[k] === v).map((p) => p.host), list = (a) => [...new Set(a)].join(", ");
    if (s.wrong) out.push(["Trace each wrong answer", "Ask the AI tool which page it used. If it's yours, correct it. If it's someone else's, ask them to. Then report the answer with the tool's feedback button."]);
    for (const p of d.pages) if (p.code === "gone") out.push([`Fix the link to ${nice(p.url)}`, "That page no longer exists."]);
    const old = d.pages.filter((p) => p.hand === "old").map((p) => nice(p.url)); if (old.length) out.push(["Update your profiles", `You marked these as out of date: ${list(old)}.`]);
    const dark = d.pages.filter((p) => !p.error && !p.readable).map((p) => p.host); if (dark.length) out.push(["Make the page readable without scripts", `${list(dark)} shows almost no text to a tool that doesn't run scripts.`]);
    if (on("name", "no").length) out.push(["Put your full name on the page", `“${val("name")}” isn't on: ${list(on("name", "no"))}.`]);
    if (on("name", "partly").length) out.push(["Write your name the same way everywhere", `The parts of “${val("name")}” appear apart or in another order on: ${list(on("name", "partly"))}.`]);
    for (const [k, t] of [["role", "Say what you do in the same words"], ["org", "Name your college or company in full"]]) { const h = [...on(k, "no"), ...on(k, "partly")]; if (h.length) out.push([t, `“${val(k)}” isn't written that way on: ${list(h)}. If you've moved on, that page may be out of date.`]); }
    const shut = s.ok.filter((p) => p.aiBlocked).map((p) => p.host); if (shut.length) out.push(["Let AI search in, if you want to be found", `robots.txt keeps out at least one AI search crawler on: ${list(shut)}. On a site you don't run, that isn't yours to change.`]);
    if (s.ok.length && d.pages.length > 1 && !s.ok.some((p) => p.linked)) out.push(["Link your pages to each other", "None of the pages read here links to the others. Links help people and tools see that they belong to the same person."]);
    if (s.asked && s.missing >= s.asked / 2) out.push(["Give AI tools something to find", "They mostly didn't know you. One plain page with your name, what you do and your work is a good start, plus a mention on a site you don't run, such as your college's."]);
    if (s.ok.length && !s.ok.some((p) => p.person)) out.push(["Label your own website", "If you have a site you can edit, add this to its home page. It tells machines which profiles are yours.", schema()]);
    return out;
  }
  const stuck = (s) => s.unread > 0 && !s.ok.length && !s.same && !d.pages.some((p) => p.hand === "old");
  function result() {
    const s = sums(), box = $("score");
    $("copy").hidden = !s.facts && !s.asked;
    if (!s.facts && !s.asked && !d.pages.length) return box.replaceChildren(el("p", { class: "none" }, "Ask an AI tool and mark its answer, or check a page. Your result will show here."));
    const f = fixes(s);
    box.replaceChildren(el("div", { class: "two-up" },
      el("div", {}, el("p", { class: "big" }, s.facts ? `${s.match} of ${s.facts}` : "None yet"), el("p", {}, !s.facts && s.same ? `You marked ${s.same === 1 ? "one page" : s.same + " pages"} as matching` : s.facts ? `facts match on the ${s.ok.length === 1 ? "one page" : s.ok.length + " pages"} that could be read` : "No page could be read yet")),
      el("div", {}, el("p", { class: "big" }, s.asked ? `${s.right} of ${s.asked}` : "None yet"), el("p", {}, s.asked ? `AI answers right, counting partly right as half. ${s.wrong} wrong, ${s.missing} didn't know you` : "No AI answers marked yet"))),
      stuck(s) ? el("div", {}, el("h3", {}, d.pages.length === 1 ? "That page can't be read from outside" : "None of those pages can be read from outside"), el("p", {}, "LinkedIn, Instagram and some other sites show a sign-in page to visitors, so there is nothing to compare yet. " + (s.waiting ? "Open yours and choose what it says in step 3, or add" : "Add") + " a page anyone can open, such as your website, GitHub or college profile.")) : "",
      !f.length && (stuck(s) || (!s.ok.length && !s.asked && !s.same)) ? "" : el("h3", {}, f.length ? "What to fix, in order" : "Nothing to fix here"), f.length ? el("ol", { class: "fixes" }, f.map(([t, x, code]) => el("li", {}, el("b", {}, t), el("p", {}, x), code ? el("pre", { tabindex: "0" }, code) : ""))) : stuck(s) ? "" : el("p", {}, s.asked && (s.ok.length || s.same) ? "Your pages agree, and the AI answers you marked look fine." : s.asked ? "The AI answers you marked look fine. Now check your own pages in step 3." : "Your pages agree. Now ask the AI tools in step 2."));
  }
  $("copy").addEventListener("click", () => { const s = sums(), f = fixes(s); copy(`What does the internet say about me?\n${s.facts ? `My pages: ${s.match} of ${s.facts} facts match.\n` : ""}${s.asked ? `AI answers: ${s.right} of ${s.asked} right, ${s.wrong} wrong, ${s.missing} didn't know me.\n` : ""}${f.length ? "\nTo fix:\n" + f.map(([t], i) => `${i + 1}. ${t}`).join("\n") + "\n" : ""}\nCheck yourself: ${location.origin}/about-me.html`, $("copy"), "Copy my result"); });
  $("clear").addEventListener("click", () => { if (!confirm("Clear your details, pages and answers from this browser?")) return; try { localStorage.removeItem(KEY); } catch {} location.reload(); });
  links(); asks(); pages(); result();
})();
