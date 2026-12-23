// Student tools. Everything stays in this browser: nothing is sent anywhere.
(function () {
  const $ = (id) => document.getElementById(id), KEY = "tejith-students-v1";
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) k.startsWith("on") ? n.addEventListener(k.slice(2), v) : v === true ? n.setAttribute(k, "") : v !== false && v != null && n.setAttribute(k, v); n.append(...kids.flat().filter((x) => x != null && x !== "")); return n; };
  let data = { sems: [{}, {}], scale: "10", target: "", left: "", msg: {}, apps: [], offers: [{}], cur: "₹" };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.sems) && Array.isArray(s.apps)) data = { ...data, ...s }; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} };

  // ---------- CGPA ----------
  const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
  function sems() {
    $("sems").replaceChildren(...data.sems.map((s, i) => {
      const f = (k, label, o) => { const id = `s${i}${k}`, inp = el("input", { id, type: "number", inputmode: "decimal", min: 0, ...o }); inp.value = s[k] ?? ""; inp.addEventListener("input", () => { s[k] = inp.value; save(); cgpa(); }); return el("div", {}, el("label", { for: id }, label), inp); };
      const name = el("input", { id: `s${i}n`, type: "text", maxlength: 40 }); name.value = s.n ?? `Semester ${i + 1}`; name.addEventListener("input", () => { s.n = name.value; save(); });
      return el("div", { class: "sem" }, el("div", {}, el("label", { for: `s${i}n` }, "Semester"), name), f("c", "Credits", { step: 0.5, max: 60 }), f("g", "SGPA", { step: 0.01, max: 10 }),
        el("button", { type: "button", class: "del", "aria-label": `Remove ${s.n || "semester " + (i + 1)}`, disabled: data.sems.length < 2, onclick: () => { data.sems.splice(i, 1); save(); sems(); cgpa(); $("addSem").focus(); } }, "Remove"));
    }));
  }
  function cgpa() {
    const max = +data.scale; let c = 0, p = 0, over = false;
    for (const s of data.sems) { const a = num(s.c), b = num(s.g); if (a > 0 && b !== null && b >= 0) { if (b > max) over = true; c += a; p += a * b; } }
    const now = c ? p / c : 0; $("cg").textContent = now.toFixed(2);
    $("cgNote").textContent = over ? `One SGPA is above ${max}. Check your grading scale below.` : c ? `Across ${c} credits, on a ${max}-point scale.` : "Fill in one semester to see your CGPA.";
    const t = num(data.target), l = num(data.left), out = $("need");
    if (t === null || !(l > 0)) return (out.textContent = "");
    if (t > max) return (out.textContent = `That's above the top of your grading scale.`);
    const need = (t * (c + l) - p) / l, best = (p + max * l) / (c + l);
    out.textContent = need > max + 1e-9 ? `${t.toFixed(2)} isn't reachable in ${l} credits. The highest you can finish on is ${best.toFixed(2)}.` : need <= 0 ? `You'd finish above ${t.toFixed(2)} whatever you score next.` : `You need an average of ${(Math.ceil(need * 100 - 1e-6) / 100).toFixed(2)} over your next ${l} credits.`;
  }
  $("addSem").addEventListener("click", () => { data.sems.push({}); save(); sems(); $(`s${data.sems.length - 1}c`).focus(); });
  for (const k of ["scale", "target", "left"]) { $(k).value = data[k]; $(k).addEventListener("input", () => { data[k] = $(k).value; save(); cgpa(); }); }

  // ---------- messages ----------
  const F = { mName: "[your name]", mCourse: "[your course and university]", mTo: "[name]", mCo: "[company]", mRole: "[role or team]", mWhen: "[dates]", mWhy: "[one specific thing about the company]", mProof: "[your best proof, with a number]" };
  const clean = (s) => s.trim().replace(/[.\s]+$/, "");
  const NOTE = 200;
  function copyBtn(text) { const b = el("button", { type: "button", class: "btn quiet", onclick: async () => { try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Select and copy"; } setTimeout(() => (b.textContent = "Copy"), 2200); } }, "Copy"); return b; }
  function drafts() {
    const v = {}; for (const k of Object.keys(F)) v[k] = clean(data.msg[k] || "") || F[k];
    const proof = v.mProof.replace(/^I\s+/i, "");
    const email = `Subject: ${v.mRole} internship, ${v.mWhen}\n\nDear ${v.mTo},\n\nI'm ${v.mName}, a ${v.mCourse.replace(/^an? /i, "")}. I'm writing to you because of ${v.mWhy}.\n\nRecently, I ${proof}. I'd like to do the same kind of careful work with the ${v.mRole} team at ${v.mCo}.\n\nI'm free ${v.mWhen}. Could we speak for 15 minutes, or is there someone better for me to write to? My CV is attached.\n\nThank you for your time,\n${v.mName}`;
    const long = `Hi ${v.mTo}, I'm ${v.mName}, a ${v.mCourse.replace(/^an? /i, "")}. I'm interested in ${v.mRole} work at ${v.mCo} and would like to learn from you. Could we connect?`, short = `Hi ${v.mTo}, I'm a student interested in ${v.mRole} work at ${v.mCo}. I'd like to learn from what you share. Could we connect? ${v.mName}`;
    const note = long.length <= NOTE ? long : short;
    const follow = `Dear ${v.mTo},\n\nI wrote last week about a ${v.mRole} internship at ${v.mCo} for ${v.mWhen}. I know your inbox is busy, so a one-line reply is plenty. If it isn't the right time, tell me when to ask again and I will.\n\nThank you,\n${v.mName}`;
    $("drafts").replaceChildren(...[["Cold email", email, ""], ["LinkedIn note", note, `${note.length} characters.${note.length > NOTE ? ` Over ${NOTE}, so shorten it if LinkedIn cuts it off.` : ""}`], ["Follow-up after a week", follow, ""]].map(([h, text, extra]) => el("article", { class: "draft" }, el("header", {}, el("h3", {}, h), copyBtn(text)), el("pre", {}, text), extra ? el("p", { class: "hint" }, extra) : "")));
  }
  for (const k of Object.keys(F)) { $(k).value = data.msg[k] || ""; $(k).addEventListener("input", () => { data.msg[k] = $(k).value; save(); drafts(); }); }

  // ---------- is it worth it ----------
  if (!Array.isArray(data.offers) || !data.offers.length) data.offers = [{}];
  const ASKS = [["work", "I'd do real work I can show later", "What would I be working on, and could I show any of it afterwards?"], ["guide", "Someone experienced would check my work", "Who would I report to, and how often would we review my work?"], ["paper", "The duties, dates and pay are in writing", "Could you send the duties, dates and stipend in writing?"], ["field", "It's in a field I want to work in", ""], ["after", "Past interns got a job or a reference", "What did your last interns go on to do?"]];
  const MONTH = 365.25 / 12 / 7, plus = (v) => Math.max(0, num(v) || 0), title = (o, i) => (o.n || "").trim() || `Offer ${i + 1}`;
  const cash = (n) => { const r = Math.round(n); return (r < 0 ? "-" : "") + data.cur + Math.abs(r).toLocaleString(data.cur === "₹" ? "en-IN" : "en-US"); };
  const sum = (o) => { const w = plus(o.w), h = plus(o.h), months = w / MONTH, cost = plus(o.rent) + plus(o.go), fee = plus(o.fee), net = (plus(o.pay) - cost) * months - fee; return { ready: w > 0 && h > 0, net, hour: net / (w * h), fee, even: months ? cost + fee / months : 0, got: ASKS.filter(([k]) => o[k]).length }; };
  function offers() {
    $("offers").replaceChildren(...data.offers.map((o, i) => {
      const f = (k, label, a) => { const id = `o${i}${k}`, inp = el("input", { id, ...(k === "n" ? { type: "text", maxlength: 50 } : { type: "number", inputmode: "decimal", min: 0 }), ...a }); inp.value = o[k] ?? ""; inp.addEventListener("input", () => { o[k] = inp.value; save(); worth(); }); return el("p", { class: "field" }, el("label", { for: id }, label), inp); };
      return el("fieldset", {}, el("legend", {}, `Offer ${i + 1}`), f("n", "Company or role"), el("div", { class: "pair" }, f("w", "Length in weeks", { max: 104 }), f("h", "Hours a week", { max: 100 }), f("pay", "Stipend a month", { placeholder: "0 if unpaid" }), f("rent", "Extra rent a month", { placeholder: "0 if at home" }), f("go", "Travel and food a month"), f("fee", "Fees they ask you to pay")),
        ASKS.map(([k, label]) => { const c = el("input", { type: "checkbox", id: `o${i}${k}` }); c.checked = !!o[k]; c.addEventListener("change", () => { o[k] = c.checked; save(); worth(); }); return el("label", { class: "own" }, c, label); }),
        data.offers.length > 1 ? el("button", { type: "button", class: "del", onclick: () => { data.offers.splice(i, 1); save(); offers(); worth(); $("addOffer").focus(); } }, `Remove offer ${i + 1}`) : "");
    }));
    $("offers").classList.toggle("duo", data.offers.length > 1); $("addOffer").hidden = data.offers.length > 1;
  }
  function worth() {
    const all = data.offers.map((o, i) => ({ o, name: title(o, i), ...sum(o) })), ready = all.filter((x) => x.ready), out = [];
    if (!ready.length) return $("worthOut").replaceChildren(el("p", { class: "sub" }, "Add the length and hours to see what you'd keep."));
    if (all.length > 1 && ready.length > 1) {
      const [a, b] = ready, gap = Math.round(a.net) - Math.round(b.net), more = a.got - b.got;
      out.push(el("p", { class: "msg" }, (gap ? `${(gap > 0 ? a : b).name} leaves you ${cash(Math.abs(gap))} better off.` : "Both leave you with the same money.") + (more ? ` ${(more > 0 ? a : b).name} ticks more of the learning list, ${Math.max(a.got, b.got)} against ${Math.min(a.got, b.got)}.` : " They tick the same number on the learning list.") + (gap && more && gap > 0 !== more > 0 ? " So you'd be choosing between money and learning." : "")));
    }
    out.push(el("div", { class: ready.length > 1 ? "offers duo" : "offers" }, ready.map((x) => {
      const asks = ASKS.filter(([k, , q]) => q && !x.o[k]).map(([, , q]) => q);
      return el("article", { class: "worth" }, el("h3", {}, x.name), el("p", { class: "big" }, cash(Math.abs(x.net))), el("p", { class: "sub" }, `${x.net < 0 ? "is what the whole internship would cost you. You'd be paying" : "is what you'd keep over the whole internship. That's"} ${data.cur}${Math.abs(x.hour).toFixed(Math.abs(x.hour) < 100 ? 2 : 0)} ${x.net < 0 ? "for every hour you work." : "an hour."}`),
        x.net < 0 ? el("p", {}, `To break even, you'd need a stipend of ${cash(Math.ceil(x.even))} a month.`) : "",
        x.fee > 0 ? el("p", { class: "msg err" }, "Be careful. Asking students to pay for an internship is a common sign of a scam. Check with your placement office before you send any money.") : "",
        el("p", {}, `Learning list: ${x.got} of ${ASKS.length}.`), asks.length ? [el("p", {}, "Ask them before you say yes:"), el("ul", {}, asks.map((q) => el("li", {}, q))), copyBtn(asks.join("\n"))] : "");
    })));
    $("worthOut").replaceChildren(...out);
  }
  $("wCur").value = data.cur; $("wCur").addEventListener("input", () => { data.cur = $("wCur").value; save(); worth(); });
  $("addOffer").addEventListener("click", () => { data.offers.push({}); save(); offers(); worth(); $("o1n").focus(); });

  // ---------- applications ----------
  const STATES = ["Applied", "Followed up", "Interview", "Offer", "Closed"], done = (a) => a.state === "Offer" || a.state === "Closed";
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const nice = (d) => (d ? new Date(d + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "No date");
  function apps() {
    const t = today(), rows = [...data.apps].sort((a, b) => done(a) - done(b) || (a.next || "9999").localeCompare(b.next || "9999"));
    if (!rows.length) return $("apps").replaceChildren();
    const row = (a) => {
      const due = !done(a) && a.next && a.next <= t;
      const st = el("select", { "aria-label": `Status of ${a.co}`, onchange: () => { a.state = st.value; save(); apps(); } }, STATES.map((s) => el("option", {}, s))); st.value = a.state;
      const nx = el("input", { type: "date", "aria-label": `Follow-up date for ${a.co}`, onchange: () => { a.next = nx.value; save(); apps(); } }); nx.value = a.next || "";
      return el("tr", { class: due ? "late" : null }, el("th", { scope: "row" }, a.co, a.role ? el("span", { class: "hint", style: "display:block;margin:0" }, a.role) : ""), el("td", {}, st), el("td", {}, nx, due ? el("span", { style: "display:block" }, a.next < t ? "Overdue" : "Due today") : ""), el("td", {}, el("button", { type: "button", class: "del", "aria-label": `Delete ${a.co}`, onclick: () => { if (!confirm(`Delete ${a.co}?`)) return; data.apps.splice(data.apps.indexOf(a), 1); save(); apps(); } }, "Delete")));
    };
    const cell = (s) => { s = String(s ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }; // a leading = would run as a formula in Excel
    const csv = el("button", { type: "button", class: "btn quiet", onclick: () => { const text = [["Company", "Role", "Status", "Follow up", "Added"], ...data.apps.map((a) => [a.co, a.role, a.state, a.next, a.at])].map((r) => r.map(cell).join(",")).join("\r\n"); const a = el("a", { href: URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv" })), download: "applications.csv" }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } }, "Download as CSV");
    const n = data.apps.filter((a) => !done(a) && a.next && a.next <= t).length;
    $("apps").replaceChildren(el("p", { class: "sub", role: "status" }, `${data.apps.length} ${data.apps.length === 1 ? "application" : "applications"}. ${n ? `${n} to follow up now.` : "Nothing due today."}`), el("div", { class: "scroll" }, el("table", {}, el("thead", {}, el("tr", {}, ["Company", "Status", "Follow up", ""].map((h) => el("th", { scope: "col" }, h || el("span", { class: "hint" }, " "))))), el("tbody", {}, rows.map(row)))), el("div", { class: "btns" }, csv));
  }
  $("appForm").addEventListener("submit", (e) => {
    e.preventDefault(); const co = $("aCo").value.trim();
    if (!co) { $("aCo").setAttribute("aria-invalid", "true"); $("aCo").focus(); $("aMsg").className = "msg err"; return ($("aMsg").textContent = "Enter the company's name."); }
    data.apps.push({ co, role: $("aRole").value.trim(), next: $("aNext").value, state: "Applied", at: today() }); save(); apps();
    $("aCo").removeAttribute("aria-invalid"); $("appForm").reset(); $("aMsg").className = "msg"; $("aMsg").textContent = `${co} added.`; $("aCo").focus();
  });
  sems(); cgpa(); drafts(); offers(); worth(); apps();
})();
