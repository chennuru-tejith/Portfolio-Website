// Student tools. Everything stays in this browser: nothing is sent anywhere.
(function () {
  const $ = (id) => document.getElementById(id), KEY = "tejith-students-v1";
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) k === "style" ? (n.style.cssText = v) : k.startsWith("on") ? n.addEventListener(k.slice(2), v) : v === true ? n.setAttribute(k, "") : v !== false && v != null && n.setAttribute(k, v); n.append(...kids.flat().filter((x) => x != null && x !== "")); return n; };
  let data = { msg: {}, apps: [] };
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.apps)) data = { msg: s.msg || {}, apps: s.apps }; } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {} };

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
  drafts(); apps();
})();
