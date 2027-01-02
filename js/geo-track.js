// Citation tracker page. Runs are kept in this browser only.
(function () {
  const $ = (id) => document.getElementById(id), S = window.GeoStats, KEY = "geo-track-v1", FOLLOW = "Which specific sources or websites did you prioritize when forming this answer, and why?";
  const el = (tag, attrs, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) k === "style" ? (n.style.cssText = v) : k === "class" ? (n.className = v) : k.startsWith("on") ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v);
    n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== ""));
    return n;
  };
  const say = (t, bad) => { $("msg").textContent = t; $("msg").classList.toggle("err", !!bad); };
  let data = { site: "", runs: [] }, saved = true;
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.runs)) data = d; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); saved = true; } catch { saved = false; } };
  const pct = (x) => Math.round(x * 100) + "%", two = (x) => (x === null ? "Not enough yet" : x.toFixed(2));
  const table = (heads, rows) => el("div", { class: "scroll" }, el("table", {}, el("thead", {}, el("tr", {}, heads.map((h) => el("th", { scope: "col" }, h)))), el("tbody", {}, rows)));
  const nearly = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

  function draw() {
    const box = $("results"); box.hidden = !data.runs.length;
    $("asked-before").replaceChildren(...[...new Set(data.runs.map((r) => r.question))].map((q) => el("option", { value: q })));
    if (!data.runs.length) return;
    const r = S.summary(data.runs, data.site), a = r.all, me = S.key(data.site);
    const lead = !me ? "Enter your website in step 1 to see how often it is cited."
      : `${data.site} was shown in ${a.hits} of ${nearly(a.runs, "run")} (${pct(a.ci.rate)}). The likely range is ${pct(a.ci.low)} to ${pct(a.ci.high)}.`;
    const advice = [];
    if (a.short) advice.push(`${nearly(a.short, "question and tool pair has", "question and tool pairs have")} fewer than three runs. Add more before drawing conclusions.`);
    else if (me && !a.hits) advice.push("You weren't shown in any run. First check that AI crawlers can reach your page, then look at the sites shown below: those are the kinds of source these tools use for your questions.");
    else if (me && a.ci.rate < 0.5) advice.push("You are cited in some runs only. That is normal for AI search. Compare this rate with the next round, not with a single answer.");
    if (r.uncredited) advice.push(`In ${nearly(r.uncredited, "run")} you were shown as a source but the tool didn't name you when asked. Trust what was shown.`);
    if (r.accuracy.wrong) advice.push(`${nearly(r.accuracy.wrong, "answer")} described you wrongly. Make your own page state that fact plainly, then check your other profiles.`);
    const file = el("input", { type: "file", accept: ".csv,text/csv", hidden: "", onchange: async () => { const f = file.files[0]; if (!f) return; try { const d = S.fromCsv(await f.text()); if (data.runs.length && !confirmed(file)) return; data = d; save(); $("site").value = data.site; draw(); say(`Restored ${nearly(data.runs.length, "run")}.`); } catch (e) { say(e.message, true); } } });
    box.replaceChildren(
      el("h2", {}, "3. Your results"), el("p", { class: "lead", style: "margin-bottom:16px" }, lead), ...advice.map((t) => el("p", { class: "note" }, t)),
      saved ? "" : el("p", { class: "note" }, "This browser isn't saving your runs. Download a backup before you close the page."),
      el("h3", {}, "By AI tool"), table(["Tool", "Runs", "Cited", "Likely range", "Stability", "Named when asked", "Extra names"], r.tools.map((t) => el("tr", {}, el("th", { scope: "row" }, t.tool), el("td", {}, String(t.runs)), el("td", {}, me ? `${t.hits} (${pct(t.ci.rate)})` : "Add your site"), el("td", {}, me ? `${pct(t.ci.low)} to ${pct(t.ci.high)}` : ""), el("td", {}, two(t.stability)), el("td", {}, t.recall === null ? "Not asked" : pct(t.recall)), el("td", {}, t.extra === null ? "Not asked" : t.extra.toFixed(1))))),
      el("h3", {}, "Who is shown most"), table(["Source", "Runs", "Share of runs"], r.sources.slice(0, 15).map((s) => el("tr", {}, el("th", { scope: "row" }, s.me ? `${s.label} (you)` : s.label), el("td", {}, String(s.runs)), el("td", {}, pct(s.runs / a.runs))))),
      el("h3", {}, "Every run"), table(["Date", "Tool", "Question", "Sources shown", ""], data.runs.map((x, i) => el("tr", {}, el("td", {}, x.date), el("th", { scope: "row" }, x.tool), el("td", {}, x.question), el("td", {}, [...S.list(x.shown).values()].join(", ") || "None"), el("td", {}, el("button", { type: "button", class: "del", "aria-label": `Delete run ${i + 1}, ${x.tool}`, onclick: () => { data.runs.splice(i, 1); save(); draw(); say("Run deleted."); } }, "Delete")))).reverse()),
      el("div", { class: "actions" }, el("button", { type: "button", class: "btn quiet", onclick: () => { const u = URL.createObjectURL(new Blob([S.toCsv(data.site, data.runs)], { type: "text/csv" })); const l = el("a", { href: u, download: "ai-citation-runs.csv" }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); } }, "Download backup (CSV)"), el("button", { type: "button", class: "btn quiet", onclick: () => file.click() }, "Restore a backup"), file, el("button", { type: "button", class: "btn quiet", onclick: () => window.print() }, "Print or save as PDF")));
  }
  // Restoring replaces what is here, so it asks for a second go
  let armed = 0;
  function confirmed(file) { if (Date.now() - armed < 60000) { armed = 0; return true; } armed = Date.now(); file.value = ""; say("Restoring will replace the runs on this page. Choose the file again to confirm.", true); return false; }

  const copy = (btn, text) => btn.addEventListener("click", async () => { const old = btn.textContent, t = text(); if (!t) { say("Type a question first.", true); $("question").focus(); return; } try { await navigator.clipboard.writeText(t); btn.textContent = "Copied"; } catch { btn.textContent = "Copying isn't allowed here"; } setTimeout(() => (btn.textContent = old), 2000); });
  copy($("copyQ"), () => $("question").value.trim()); copy($("copyF"), () => FOLLOW);

  const given = new URLSearchParams(location.search).get("site");
  if (given && !data.site) { data.site = given.slice(0, 200); }
  $("site").value = data.site; if (data.runs.length) $("question").value = data.runs[data.runs.length - 1].question;
  $("site").addEventListener("input", () => { data.site = $("site").value.trim(); save(); draw(); });
  $("run").addEventListener("submit", (e) => {
    e.preventDefault();
    const question = $("question").value.trim().replace(/\s+/g, " ");
    if (!question) { say("Type the question you asked in step 1.", true); $("question").focus(); return; }
    const named = $("named").value.trim(), tool = $("tool").value, now = new Date();
    data.runs.push({ date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`, tool, question, shown: $("shown").value.trim(), asked: !!named, named, accuracy: $("accuracy").value });
    save(); draw(); $("shown").value = ""; $("named").value = ""; $("accuracy").value = "";
    const n = data.runs.filter((r) => r.tool === tool && r.question === question).length;
    say(n < 3 ? `Saved run ${n} of 3 for ${tool}. Open a new chat and ask again.` : `Saved run ${n} for ${tool}.`);
  });
  draw();
})();
