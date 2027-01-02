// The admin page. Signs in with the owner's GitHub key, edits content/site.json and uploads files, and saves them as one commit.
// There is no server side: GitHub decides who may change the site. Vercel then rebuilds it (build.js puts site.json on top of data.js).
(function () {
  const REPO = "chennuru-tejith/Portfolio-Website", BRANCH = "main", FILE = "content/site.json", UP = "assets/uploads/", KEY = "tejith-admin-key";
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); kids.flat().forEach((k) => k != null && n.append(k)); return n; };
  const copy = (x) => JSON.parse(JSON.stringify(x));

  // ---------- what can be edited ----------
  const t = (k, label, o = {}) => ({ k, label, type: "text", ...o });
  const DATE = "Such as Dec 2026.";
  const SECTIONS = [
    { group: "Blog", id: "posts", name: "Blog posts", one: "post", sub: "Write here whenever you like. What you type is kept in this browser as you go, and nothing is public until you press Publish.", title: (x) => (x.title ? x.title + (x.draft ? " (not ready yet)" : "") : ""), pic: "image", make: () => ({ id: "p" + Date.now().toString(36), date: new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) }), fields: [t("title", "Title", { need: 1 }), t("body", "Your post", { type: "post", need: 1 }), t("date", "Date", { type: "date", need: 1 }), t("image", "Main photo", { type: "image", hint: "Shown at the top of the post and in the list." }), t("alt", "What the main photo shows", { hint: "For people who can't see it, such as Students outside the new classroom." }), t("summary", "Short description", { hint: "One or two sentences for the list. If empty, the start of your post is used." }), t("draft", "Not ready yet. Keep it only in this browser when I publish other things", { type: "tick" })] },
    { group: "Home", id: "gallery", name: "Gallery", one: "photo", sub: "Photos on your home page. The section hides itself when it's empty.", title: (x) => x.caption, pic: "src", fields: [t("src", "Photo", { type: "image", need: 1 }), t("caption", "Caption", { need: 1, hint: "Shown under the photo." }), t("stop", "Place on the timeline", { type: "pick", of: ["", "School in Hyderabad", "I joined O.P. Jindal Global University", "Two letters in the first year", "Finance intern, Ion Exchange", "Election Commission", "Project management intern, Dr. Reddy’s", "University Day", "Student representative, COGSASH", "Two clubs at once", "Operations intern, Round Table India", "Student Grievance Redressal Committee", "Third in my batch", "Writing There Is No Page One"], hint: "Optional. The photo then shows at that stop too." }), t("alt", "What the photo shows", { hint: "Read aloud to people who can't see it. If empty, the caption is used." })] },
    { group: "Home", id: "updates", name: "What's new", one: "update", sub: "The line at the top of your home page. Only the first one shows.", title: (x) => x.text, fields: [t("text", "Update", { need: 1 }), t("date", "Date", { need: 1, hint: DATE }), t("link", "Link", { type: "link", hint: "A web address, or #research, #work, #about or #contact." })] },
    { group: "Home", id: "_photo", name: "Portrait and CV", sub: "Your main photo and the CV visitors download.", fields: [t("photo", "Portrait", { type: "image", need: 1 }), t("profile.cv", "CV", { type: "file", need: 1 }), t("currently.working", "Working on now"), t("currently.reading", "Reading now"), t("currently.learning", "Learning now")] },
    { group: "Inbox", id: "_post", name: "Messages", custom: 1, fields: [] },
    { group: "Inbox", id: "_inbox", name: "New recommendations", custom: 1, fields: [] },
    { group: "People", id: "_lights", name: "Lights out board", custom: 1, fields: [] },
    { group: "People", id: "recommendations", name: "Recommendations", one: "recommendation", sub: "Shown on your About page. Use their exact words, and only add one if they agreed in writing.", title: (x) => x.name, fields: [t("quote", "What they wrote", { type: "area", need: 1 }), t("name", "Name", { need: 1 }), t("role", "Role", { need: 1 }), t("org", "Organisation"), t("relation", "How they know you", { hint: "Such as Supervised Tejith at Round Table India, 2026." }), t("link", "Their LinkedIn profile", { type: "link", hint: "Lets recruiters verify it." }), t("permission", "They agreed in writing to this being published", { type: "tick", need: 1 })] },
    { group: "People", id: "endorsements", name: "LinkedIn endorsements", one: "endorsement", sub: "Endorsements or comments you have permission to quote. Shown on your About page.", title: (x) => x.name, fields: [t("quote", "What they wrote", { type: "area", need: 1 }), t("name", "Name", { need: 1 }), t("role", "Role and organisation"), t("kind", "Kind", { type: "pick", of: ["Endorsement", "Comment"] }), t("link", "Link", { type: "link" }), t("permission", "They agreed to this being published", { type: "tick", need: 1 })] },
    { group: "People", id: "guestbook", name: "Guestbook", one: "note", sub: "Notes visitors emailed you. The guestbook shows on your Contact page once it has a note.", title: (x) => x.name, fields: [t("note", "Note", { type: "area", need: 1 }), t("name", "Name", { need: 1 }), t("org", "Organisation"), t("date", "Date", { hint: DATE })] },
    { group: "People", id: "linkedinPosts", name: "LinkedIn posts", one: "post", sub: "Your latest posts. The first three show.", title: (x) => x.text, fields: [t("text", "First line or two", { type: "area", need: 1 }), t("date", "Date", { need: 1, hint: DATE }), t("url", "Link to the post", { type: "link", need: 1 })] },
    { group: "Work", id: "experience", name: "Internships", one: "internship", sub: "Newest first. These also feed your résumé page and the text AI tools read.", title: (x) => x.role + ", " + x.org, min: 1, fields: [t("role", "Role", { need: 1, hint: "Case studies are matched by this title, so changing an existing one hides its case study." }), t("org", "Organisation", { need: 1 }), t("when", "When and where", { need: 1, hint: "Such as Jun 2026 to Jul 2026 · Hyderabad." }), t("result", "What came of it", { type: "area", hint: "One or two sentences, shown at the top of your Work page." }), t("points", "What you did", { type: "lines", need: 1 })] },
    { group: "Work", id: "leadership", name: "Leadership", one: "role", title: (x) => x.role + ", " + x.org, fields: [t("role", "Role", { need: 1 }), t("org", "Organisation", { need: 1 }), t("when", "When", { need: 1, hint: "Such as Feb 2026 to Nov 2026, or Aug 2026 to Present." })] },
    { group: "Work", id: "projects", name: "Projects", one: "project", sub: "The first project is the large featured one.", title: (x) => x.name, min: 1, make: () => ({ id: "p" + Date.now().toString(36), types: ["Tech"], moves: [] }), fields: [t("name", "Name", { need: 1 }), t("blurb", "What it does", { type: "area", need: 1 }), t("types", "Type", { type: "lines", need: 1, hint: "One per line, such as Finance or Tech." }), t("moves", "Main features", { type: "lines" }), t("live", "Live link", { type: "link" }), t("repo", "Source code link", { type: "link" })] },
    { group: "Work", id: "achievements", name: "Honours", one: "honour", sub: "Add a scan and it gets a View certificate button.", title: (x) => x.year + ": " + x.text, make: () => ({ icon: "medal", tags: [] }), fields: [t("text", "Honour", { type: "area", need: 1 }), t("year", "Year", { need: 1 }), t("image", "Certificate scan", { type: "image", hint: "Cover any ID or roll number first." })] },
    { group: "Work", id: "certifications", name: "Certifications", one: "certification", title: (x) => x.name, fields: [t("name", "Name", { need: 1 }), t("issuer", "Issued by", { need: 1 }), t("verify", "Link to verify it", { type: "link" })] },
    { group: "Work", id: "education", name: "Education", one: "entry", title: (x) => x.degree, min: 1, fields: [t("degree", "Degree", { need: 1 }), t("school", "School", { need: 1 }), t("when", "When", { need: 1 }), t("score", "Score", { need: 1 })] },
    { group: "Work", id: "skills", name: "Skills", one: "group", title: (x) => x.group, make: () => ({ icon: "star" }), fields: [t("group", "Group", { need: 1 }), t("items", "Skills", { type: "lines", need: 1 })] },
    { group: "Research", id: "writing", name: "Papers and writing", one: "piece", sub: "Newest first. The first one gets the Cite this button.", title: (x) => x.title, min: 1, make: () => ({ kind: "Essay" }), fields: [t("title", "Title", { need: 1 }), t("kind", "Kind", { type: "pick", of: ["Research paper", "Case study", "Essay", "Blog"] }), t("summary", "Summary", { type: "area", need: 1 }), t("venue", "Where it appeared", { need: 1, hint: "Course, journal, blog or Sole author." }), t("date", "Date", { need: 1 }), t("status", "Status", { hint: "Such as In progress. Clear it once the piece is published." }), t("url", "PDF or link", { type: "file" })] },
    { group: "Research", id: "_stage", name: "GEO paper stage", sub: "The progress line under your paper.", fields: [t("geoStage", "Stage", { type: "pick", of: ["Research", "Draft", "Review", "Published"] })] },
    { group: "Research", id: "notes", name: "Notes from the field", one: "note", title: (x) => x.title, fields: [t("title", "Title", { need: 1 }), t("date", "Date", { need: 1 }), t("body", "Note", { type: "area", need: 1 })] },
    { group: "About", id: "_about", name: "About you", sub: "Your summary and the bios used in the press kit and by AI tools.", fields: [t("profile.title", "Title", { need: 1 }), t("profile.location", "Location", { need: 1 }), t("profile.summary", "Résumé summary", { type: "area", need: 1 }), t("bios.short", "Short bio, about 25 words", { type: "area", need: 1 }), t("bios.long", "Long bio, about 100 words", { type: "area", need: 1 }), t("profile.languages", "Languages", { type: "lines", need: 1 }), t("offClock", "Off the clock", { type: "area" }), t("homeNote", "One line about Hyderabad", { hint: "Shown on the map." })] },
    { group: "About", id: "books", name: "Bookshelf", one: "book", sub: "Hidden until you add a book.", title: (x) => x.title, fields: [t("title", "Title", { need: 1 }), t("author", "Author", { need: 1 }), t("note", "What it changed for you", { need: 1 })] },
    { group: "About", id: "documents", name: "Documents", one: "document", sub: "Files visitors can download. Anyone can open these.", title: (x) => x.name, make: () => ({ type: "PDF" }), fields: [t("name", "Name", { need: 1 }), t("url", "File", { type: "file", need: 1 })] },
    { group: "About", id: "faq", name: "Questions and answers", one: "question", sub: "Used on your plain profile page, which search engines and AI tools read.", title: (x) => x.q, fields: [t("q", "Question", { need: 1 }), t("a", "Answer", { type: "area", need: 1 })] },
    { group: "Contact", id: "_avail", name: "Availability", fields: [t("availability.windows", "When you're free", { type: "lines", need: 1 }), t("availability.type", "Type of work", { need: 1 }), t("availability.roles", "Roles", { type: "lines", need: 1 }), t("availability.locations", "Where", { need: 1 }), t("availability.response", "Reply time", { need: 1 })] },
    { group: "Contact", id: "interviewSlots", name: "Interview slots", one: "day", sub: "Times are in India time. Past ones hide themselves.", title: (x) => x.date, fields: [t("date", "Date", { type: "date", need: 1 }), t("times", "Times", { type: "times", need: 1, hint: "One per line in 24-hour time, such as 16:30." })] },
    { group: "Contact", id: "_links", name: "Links", fields: [t("bookingUrl", "Call booking link", { type: "link", hint: "Such as your Calendly page. If empty, visitors pick a time on your site instead." }), t("profile.linkedin", "LinkedIn", { type: "link", need: 1 }), t("profile.github", "GitHub", { type: "link", need: 1 }), t("goatcounter", "GoatCounter code", { hint: "For the optional visitor counter." })] },
    { group: "Contact", id: "changelog", name: "Change log", one: "month", sub: "What changed on your site, newest first.", title: (x) => x.month, fields: [t("month", "Month", { need: 1, hint: DATE }), t("items", "Changes", { type: "lines", need: 1 })] },
  ];

  // ---------- state ----------
  const BASE = window.PORTFOLIO;
  let key = "", saved = {}, was = null, now = null, cur = SECTIONS.find((s) => s.id === "_post"), openItem = -1, busy = false;
  const files = new Map(); // path -> { data (base64), view }
  const get = (o, path) => path.split(".").reduce((x, k) => (x == null ? x : x[k]), o);
  const put = (o, path, v) => { const ks = path.split("."), last = ks.pop(); ks.reduce((x, k) => (x[k] = x[k] || {}), o)[last] = v; };
  const merged = (edits) => {
    const d = copy(BASE);
    for (const k of Object.keys(edits)) d[k] = k === "profile" ? { ...d.profile, ...copy(edits.profile) } : copy(edits[k]);
    d.achievements.forEach((a, i) => { if (!a.tags) a.tags = (BASE.achievementTags || [])[i] || []; });
    return d;
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pub = (d, k) => (k === "posts" ? (d.posts || []).filter((p) => !p.draft) : d[k]); // unfinished posts never leave this browser
  const changedKeys = () => Object.keys(now).filter((k) => !same(pub(now, k), pub(was, k)));
  const changedSections = () => SECTIONS.filter((s) => (s.one ? !same(pub(now, s.id) || [], pub(was, s.id) || []) : s.fields.some((f) => !same(get(now, f.k), get(was, f.k)))));

  // ---------- posts being written are kept in this browser, so closing the tab loses nothing but their photos ----------
  const DESK = "tejith-posts"; let known = new Set(), lost = false;
  const keep = () => { try { const w = new Map((was.posts || []).map((p) => [p.id, p])), mine = (now.posts || []).filter((p) => p.draft || !same(p, w.get(p.id))); mine.length ? localStorage.setItem(DESK, JSON.stringify(mine)) : localStorage.removeItem(DESK); } catch {} };
  function recover() {
    let mine = []; try { mine = JSON.parse(localStorage.getItem(DESK) || "[]"); } catch {}
    const here = (p) => files.has(p) || known.has(p); now.posts = now.posts || [];
    for (const p of mine) {
      if (p.image && !here(p.image)) { delete p.image; lost = true; }
      p.body = String(p.body || "").replace(/!\[[^\]]*\]\((assets\/uploads\/[\w.-]+)\)\n*/g, (m, f) => (here(f) ? m : ((lost = true), "")));
      const i = now.posts.findIndex((x) => x.id === p.id); i < 0 ? now.posts.unshift(p) : (now.posts[i] = p);
    }
  }

  // ---------- GitHub ----------
  class Fault extends Error { constructor(status, text) { super(text); this.status = status; } }
  async function gh(path, method = "GET", body) {
    let r;
    try { r = await fetch("https://api.github.com/" + path, { method, cache: "no-store", headers: { Authorization: "Bearer " + key, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, body: body ? JSON.stringify(body) : undefined }); }
    catch { throw new Fault(0, "GitHub couldn't be reached. Check your connection and try again."); }
    if (r.ok) return r.json();
    const why = { 401: "GitHub didn't accept that key. It may have expired or been deleted.", 403: "This key isn't allowed to do that. Check that Contents is set to Read and write.", 404: "This key can't open the website's repository. Check that Portfolio-Website is selected." }[r.status];
    throw new Fault(r.status, why || `GitHub returned error ${r.status}. Try again in a moment.`);
  }
  const repo = (path, method, body) => gh(`repos/${REPO}${path ? "/" + path : ""}`, method, body);
  const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
  async function head() {
    const ref = await repo(`git/ref/heads/${BRANCH}`), commit = await repo(`git/commits/${ref.object.sha}`), tree = await repo(`git/trees/${commit.tree.sha}?recursive=1`);
    const at = tree.tree.find((x) => x.path === FILE);
    return { sha: ref.object.sha, tree: commit.tree.sha, paths: new Set(tree.tree.map((x) => x.path)), edits: at ? JSON.parse(decode((await repo(`git/blobs/${at.sha}`)).content)) : {} };
  }

  // ---------- signing in ----------
  // the key lives in this tab only. Older versions could keep it in the browser for good, so that copy is wiped
  try { localStorage.removeItem(KEY); } catch {}
  const store = { read() { try { return sessionStorage.getItem(KEY) || ""; } catch { return ""; } }, write(v) { try { sessionStorage.setItem(KEY, v); } catch {} }, clear() { try { sessionStorage.removeItem(KEY); } catch {} } };
  const say = (node, text, cls = "") => { node.textContent = text; node.className = (node.id === "keyMsg" ? "msg " : "") + cls; };
  async function signIn(k, fresh) {
    key = k; say($("#keyMsg"), "Signing in…");
    try {
      const r = await repo("");
      if (!r.permissions || !r.permissions.push) throw new Fault(403, "This key can read the site but not change it. Set Contents to Read and write.");
      const h0 = await head(); saved = h0.edits; known = h0.paths;
      if (fresh) store.write(k);
      const me = await gh("user").catch(() => null);
      $("#who").textContent = me ? me.login : "Signed in";
      was = merged(saved); now = copy(was); recover();
      $("#key").value = ""; $("#signin").hidden = true; $("#desk").hidden = false; $("#out").hidden = false;
      menu(); panel(); loadMail(); loadPost();
    } catch (e) { key = ""; if (e.status === 401) store.clear(); say($("#keyMsg"), e.message, "err"); }
  }
  $("#keyForm").addEventListener("submit", (e) => { e.preventDefault(); const k = $("#key").value.trim(); if (!k) return say($("#keyMsg"), "Paste your key first.", "err"); signIn(k, true); });
  $("#out").addEventListener("click", () => { if (changedSections().length && !confirm("Sign out and lose your unpublished changes?")) return; store.clear(); leaving = true; location.reload(); });

  // ---------- menu ----------
  const phone = matchMedia("(max-width: 760px)");
  function menu() {
    const box = $("#menu"); box.replaceChildren(); let g = "";
    const count = (s) => s.custom ? (s.id === "_inbox" && mail && mail.length ? String(mail.length) : s.id === "_post" && post && post.some((m) => !m.done) ? String(post.filter((m) => !m.done).length) : "") : (s.one ? String(now[s.id] ? now[s.id].length : 0) : "");
    if (phone.matches) {
      const sel = el("select", { ariaLabel: "Section" }); let og;
      SECTIONS.forEach((s, i) => { if (s.group !== g) { g = s.group; og = el("optgroup", { label: g }); sel.append(og); } og.append(el("option", { value: i, selected: s === cur, textContent: s.name + (count(s) ? ` (${count(s)})` : "") })); });
      sel.addEventListener("change", () => go(SECTIONS[sel.value])); box.append(sel); return;
    }
    SECTIONS.forEach((s) => {
      if (s.group !== g) { g = s.group; box.append(el("p", { textContent: g })); }
      const b = el("button", { type: "button" }, el("span", { textContent: s.name }), el("small", { textContent: count(s) }));
      if (s === cur) b.setAttribute("aria-current", "true");
      b.addEventListener("click", () => go(s)); box.append(b);
    });
  }
  phone.addEventListener("change", () => now && menu());
  function go(s) { cur = s; openItem = -1; menu(); panel(); $("#panel").focus({ preventScroll: true }); scrollTo(0, 0); }

  // ---------- fields ----------
  let uid = 0;
  const src = (path) => (files.has(path) ? files.get(path).view : path);
  const isPath = (v) => /^assets\//.test(v || "");
  function field(f, obj, path, redraw) {
    const id = "f" + ++uid, v = get(obj, path), box = el("div", { className: "field" }), set = (x) => { put(obj, path, x); if (cur.id === "posts") keep(); dock(); };
    const label = el("label", { htmlFor: id, textContent: f.label + (f.need || f.type === "tick" ? "" : " (optional)") });
    let input;
    if (f.type === "tick") {
      input = el("input", { type: "checkbox", id, checked: !!v }); input.addEventListener("change", () => set(input.checked));
      const l = el("label", { className: "tick" }, input, f.label); box.append(l); input.dataset.path = path; return box;
    }
    if (f.type === "image" || f.type === "file") {
      box.append(label);
      if (f.type === "image" && v) box.append(el("img", { className: "shot", src: src(v), alt: "Current picture" }));
      else if (v && isPath(v)) box.append(el("p", { className: "now" }, files.has(v) ? "New file ready to publish." : el("a", { href: v, target: "_blank", rel: "noopener", textContent: v.split("/").pop() })));
      if (f.type === "file" && f.k === "url") {
        const link = el("input", { type: "text", id: id + "l", value: isPath(v) ? "" : v || "", placeholder: "https://…", ariaLabel: f.label + ": web address" });
        link.addEventListener("input", () => set(link.value.trim())); link.dataset.path = path; box.append(link, el("p", { className: "hint", textContent: "Paste a link, or choose a PDF:" }));
      }
      input = el("input", { type: "file", id, accept: f.type === "image" ? "image/*" : "application/pdf" });
      const note = el("p", { className: "hint", textContent: f.hint || (f.type === "image" ? "It's resized for you, and hidden location data is removed." : "PDF, up to 10 MB.") });
      input.addEventListener("change", async () => {
        const file = input.files[0]; if (!file) return;
        note.className = "hint"; note.textContent = "Preparing…";
        try { set(f.type === "image" ? await picture(file) : await pdf(file)); redraw(); }
        catch (e) { note.className = "hint err"; note.textContent = e.message; input.value = ""; }
      });
      if (f.type === "image") input.dataset.path = path;
      box.append(input, note);
      if (v && !f.need) { const x = el("button", { type: "button", className: "btn quiet", textContent: "Remove " + (f.type === "image" ? "picture" : "file or link") }); x.addEventListener("click", () => { set(""); redraw(); }); box.append(x); }
      return box;
    }
    if (f.type === "post") return writer(f, obj, path, label, id, set);
    const lines = f.type === "lines" || f.type === "times";
    if (f.type === "pick") { input = el("select", { id }, [...new Set([...(v ? [v] : [""]), ...f.of])].map((x) => el("option", { value: x, textContent: x || "Choose…", selected: x === (v || "") }))); }
    else if (f.type === "area" || lines) input = el("textarea", { id, value: lines ? (v || []).join("\n") : v || "", rows: lines ? Math.max(3, (v || []).length + 1) : Math.min(12, Math.max(4, Math.ceil(String(v || "").length / 75))) });
    else input = el("input", { id, type: f.type === "date" ? "date" : "text", value: v || "" });
    input.addEventListener("input", () => { input.removeAttribute("aria-invalid"); set(lines ? input.value.split("\n").map((x) => x.trim()).filter(Boolean) : input.value); });
    input.dataset.path = path; box.append(label, input);
    const hint = f.hint || (f.type === "lines" ? "One per line." : ""); if (hint) { const h = el("p", { className: "hint", id: id + "h", textContent: hint }); input.setAttribute("aria-describedby", h.id); box.append(h); }
    return box;
  }

  // the writing box: a few buttons, a word count and a preview that looks like the real page
  function writer(f, obj, path, label, id, set) {
    const box = el("div", { className: "field writer" }), area = el("textarea", { id, value: get(obj, path) || "", rows: 18, spellcheck: true }), look = el("div", { className: "look", hidden: true }), count = el("p", { className: "hint", id: id + "h" }); area.dataset.path = path; area.setAttribute("aria-describedby", id + "h");
    const tell = (text) => { const n = POST.words(area.value); count.className = "hint"; count.textContent = text || (n ? `${n} words, about ${Math.max(1, Math.round(n / 220))} minute read. Leave an empty line between paragraphs.` : "Leave an empty line between paragraphs."); };
    const changed = () => { area.removeAttribute("aria-invalid"); set(area.value); tell(); }; area.addEventListener("input", changed);
    const wrap = (a, b, empty) => { const s = area.selectionStart, e = area.selectionEnd, t = area.value.slice(s, e) || empty; area.setRangeText(a + t + b, s, e, "end"); area.focus(); area.setSelectionRange(s + a.length, s + a.length + t.length); changed(); };
    const block = (t) => { const s = area.selectionStart, v = area.value, pre = !s || /\n\n$/.test(v.slice(0, s)) ? "" : /\n$/.test(v.slice(0, s)) ? "\n" : "\n\n"; area.setRangeText(pre + t, s, area.selectionEnd, "end"); area.focus(); changed(); };
    const prefix = (p, empty) => { const s = area.value.lastIndexOf("\n", area.selectionStart - 1) + 1, e = Math.max(area.selectionEnd, s), t = area.value.slice(s, e); if (!t.trim()) return block(p + empty); area.setRangeText(t.split("\n").map((x) => (x.trim() ? p + x : x)).join("\n"), s, e, "end"); area.focus(); changed(); };
    const b = (text, fn) => { const x = el("button", { type: "button", className: "btn quiet", textContent: text }); x.addEventListener("click", fn); return x; };
    const file = el("input", { type: "file", accept: "image/*", hidden: true });
    file.addEventListener("change", async () => { if (!file.files[0]) return; tell("Preparing the photo…"); try { const p = await picture(file.files[0]); block(`![Write a caption here](${p})\n\n`); } catch (e) { count.className = "hint err"; count.textContent = e.message; } file.value = ""; });
    const see = b("Preview", () => { const on = look.hidden; look.hidden = !on; area.hidden = on; see.textContent = on ? "Keep writing" : "Preview"; [...bar.children].forEach((x) => { if (x !== see) x.disabled = on; }); if (on) { look.innerHTML = POST.render(area.value, src) || "<p>Nothing written yet.</p>"; } else area.focus(); });
    const bar = el("div", { className: "wbar" }, b("Heading", () => prefix("## ", "Heading")), b("Bold", () => wrap("**", "**", "bold words")), b("List", () => prefix("- ", "First point")), b("Quote", () => prefix("> ", "A line worth quoting")), b("Link", () => { const u = prompt("Paste the web address"); if (u && /^https:\/\/\S+$/.test(u.trim())) wrap("[", `](${u.trim()})`, "words to click"); else if (u) { count.className = "hint err"; count.textContent = "The address should start with https://"; } }), b("Photo", () => file.click()), see);
    tell(lost ? "Your words from last time are here. Photos you hadn't published weren't kept, so please add them again." : ""); lost = false; box.append(label, bar, area, look, file, count); return box;
  }

  // ---------- files ----------
  const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.onerror = () => no(new Error("That file couldn't be read.")); r.readAsDataURL(blob); });
  async function add(blob, ext) { const path = `${UP}${cur.id.replace("_", "")}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.${ext}`; files.set(path, { data: await b64(blob), view: URL.createObjectURL(blob) }); return path; }
  async function picture(file) {
    const img = new Image(), u = URL.createObjectURL(file); img.src = u;
    try { await img.decode(); } catch { throw new Error("This browser can't open that picture. Try a JPG or PNG."); }
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = el("canvas", { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    const make = (type) => new Promise((ok) => c.toBlob(ok, type, 0.84));
    let b = await make("image/webp"); if (!b || b.type !== "image/webp") b = await make("image/jpeg"); // Safari can't write WebP
    return add(b, b.type === "image/webp" ? "webp" : "jpg");
  }
  async function pdf(file) {
    if (file.size > 10e6) throw new Error("That file is over 10 MB. Export a smaller PDF.");
    if (!(await file.slice(0, 5).text()).startsWith("%PDF")) throw new Error("That isn't a PDF.");
    return add(file, "pdf");
  }

  // ---------- recommendations people wrote on recommend.html ----------
  const LINK = new URL("recommend.html", location.href).href;
  let mail = null; // null until loaded
  async function recs(body) {
    let r; try { r = await fetch("api/recommendations", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "X-GitHub-Key": key }, body: JSON.stringify(body) }); } catch { throw new Error("The inbox couldn't be reached. Check your connection."); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "The inbox couldn't be opened just now."); return j;
  }
  const added = (id) => (now.recommendations || []).some((x) => x.rid === id);
  async function loadMail() { try { mail = (await recs({ action: "list" })).items || []; menu(); if (cur.id === "_inbox") panel(); } catch (e) { if (cur.id === "_inbox") inbox(e.message); } }
  function inbox(problem) {
    const box = $("#panel"); box.replaceChildren(el("h2", { textContent: "New recommendations" }), el("p", { className: "sub", textContent: "What people wrote on your recommendation page. Nothing here is public until you add it and press Publish." }));
    const copyIt = el("button", { type: "button", className: "btn quiet", textContent: "Copy the link to send" });
    copyIt.addEventListener("click", async () => { try { await navigator.clipboard.writeText(LINK); copyIt.textContent = "Copied"; } catch { copyIt.textContent = "Select the link and copy it"; } setTimeout(() => (copyIt.textContent = "Copy the link to send"), 2500); });
    box.append(el("div", { className: "field" }, el("label", { htmlFor: "recLink", textContent: "Send this link to professors and supervisors" }), el("input", { id: "recLink", type: "text", readOnly: true, value: LINK })), copyIt);
    if (problem) { const b = el("button", { type: "button", className: "btn", textContent: "Try again" }); b.addEventListener("click", () => { inbox(); loadMail(); }); box.append(el("p", { className: "none", textContent: problem }), b); return dock(); }
    if (!mail) { box.append(el("p", { className: "none", textContent: "Opening your inbox…" })); return dock(); }
    if (!mail.length) box.append(el("p", { className: "none", textContent: "Nothing new yet. When someone writes one, it shows up here." }));
    mail.forEach((x) => {
      const card = el("article", { className: "letter" }, el("blockquote", { textContent: x.quote }), el("p", {}, el("b", { textContent: x.name }), el("br"), [x.role, x.org].filter(Boolean).join(", "), el("br"), x.relation),
        el("p", { className: "hint", textContent: `Sent ${new Date(x.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} from ${x.email}. Check that this really is their address before you publish. It's never shown on your site.` }));
      if (/^https:\/\//.test(x.link)) card.append(el("p", {}, el("a", { href: x.link, target: "_blank", rel: "noopener noreferrer", textContent: x.link })));
      const yes = el("button", { type: "button", className: "btn", disabled: added(x.id), textContent: added(x.id) ? "Added. Press Publish below" : "Add to my site" });
      yes.addEventListener("click", () => { now.recommendations = now.recommendations || []; now.recommendations.unshift({ quote: x.quote, name: x.name, role: x.role, org: x.org, relation: x.relation, link: x.link, permission: true, rid: x.id }); menu(); panel(); });
      const no = el("button", { type: "button", className: "btn quiet rm", disabled: added(x.id), textContent: "Delete" });
      no.addEventListener("click", async () => { if (!confirm(`Delete the recommendation from ${x.name}? This can't be undone.`)) return; no.disabled = true; try { await recs({ action: "delete", id: x.id }); mail = mail.filter((m) => m !== x); menu(); panel(); } catch (e) { no.disabled = false; alert(e.message); } });
      card.append(el("div", { className: "tools" }, yes, no)); box.append(card);
    });
    dock();
  }

  // ---------- messages people sent from the Contact page ----------
  const KIND = { internship: "Internship", project: "Project", hello: "Hello", call: "Call request" };
  let post = null;
  async function mailbox(body) {
    let r; try { r = await fetch("api/messages", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "X-GitHub-Key": key }, body: JSON.stringify(body) }); } catch { throw new Error("The inbox couldn't be reached. Check your connection."); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "The inbox couldn't be opened just now."); return j;
  }
  async function loadPost() { try { post = (await mailbox({ action: "list" })).items || []; menu(); if (cur.id === "_post") letters(); } catch (e) { if (cur.id === "_post") letters(e.message); } }
  const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const canKnock = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  async function bell(box) { // alerts on this device: a knock that says someone wrote, never what they wrote
    const note = el("p", { className: "hint", role: "status" }), b = el("button", { type: "button", className: "btn quiet", textContent: "Turn on alerts on this device" }); let on = null;
    box.append(el("div", { className: "bell" }, b, note));
    if (!canKnock()) { b.disabled = true; note.textContent = "This browser can't receive alerts. On an iPhone, add this page to your Home Screen first. Until then, check here every day or two."; return; }
    const show = (text, bad) => { b.textContent = on ? "Turn off alerts on this device" : "Turn on alerts on this device"; note.className = "hint" + (bad ? " err" : ""); note.textContent = text || (on ? "This device tells you when someone writes." : "Nothing tells you about a new message until you turn this on."); };
    try { const w = await navigator.serviceWorker.getRegistration("/admin.html"); on = w && await w.pushManager.getSubscription(); } catch {}
    show();
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        if (on) { await mailbox({ action: "alert_off", endpoint: on.endpoint }); await on.unsubscribe(); on = null; show(); }
        else {
          if (await Notification.requestPermission() !== "granted") throw new Error("Notifications are blocked for this site. Allow them in your browser's site settings, then try again.");
          const w = await navigator.serviceWorker.register("/knock.js", { scope: "/admin.html" }); if (!w.active) await new Promise((ok) => { const s = w.installing || w.waiting; s.addEventListener("statechange", () => s.state === "activated" && ok()); });
          const sub = await w.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes((await mailbox({ action: "alert_key" })).key) });
          try { await mailbox({ action: "alert_on", endpoint: sub.endpoint }); } catch (e) { await sub.unsubscribe(); throw e; }
          on = sub; const t = await mailbox({ action: "alert_test" }); show(t.sent ? "Alerts are on. A test should appear in a moment." : "Alerts are on, but the test couldn't be sent. Try turning them off and on again.", !t.sent);
        }
      } catch (e) { show(e.message, true); }
      b.disabled = false;
    });
  }
  function letters(problem) {
    const box = $("#panel"); box.replaceChildren(el("h2", { textContent: "Messages" }), el("p", { className: "sub", textContent: "What people sent from your Contact page, newest first. Your site tells them you reply within 48 hours. Messages are deleted after 12 months." })); bell(box);
    if (problem) { const b = el("button", { type: "button", className: "btn", textContent: "Try again" }); b.addEventListener("click", () => { letters(); loadPost(); }); box.append(el("p", { className: "none", textContent: problem }), b); return dock(); }
    if (!post) { box.append(el("p", { className: "none", textContent: "Opening your inbox…" })); return dock(); }
    if (!post.length) box.append(el("p", { className: "none", textContent: "No messages yet." }));
    [...post].sort((a, b) => a.done - b.done).forEach((x) => {
      const day = new Date(x.created_at).toLocaleString("en-IN", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }), subject = x.kind === "call" ? `Our call: ${x.slot}` : `Re: your message on my website`, hello = `Hi ${x.name.split(" ")[0]},\n\n`;
      const card = el("article", { className: "letter" + (x.done ? " done" : "") }, el("p", {}, el("b", { textContent: x.name }), x.org ? `, ${x.org}` : "", el("br"), `${KIND[x.kind]}, ${day}`), x.slot ? el("p", { textContent: `Wants to talk on ${x.slot}` }) : null, x.body ? el("blockquote", { textContent: x.body }) : null, el("p", { className: "hint", textContent: x.email }));
      const reply = el("a", { className: "btn", target: "_blank", rel: "noopener noreferrer", textContent: "Reply in Gmail", href: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(x.email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(hello)}` });
      const done = el("button", { type: "button", className: "btn quiet", textContent: x.done ? "Mark as not done" : "Mark as done" }), no = el("button", { type: "button", className: "btn quiet rm", textContent: "Delete" });
      done.addEventListener("click", async () => { done.disabled = true; try { await mailbox({ action: "done", id: x.id, done: !x.done }); x.done = !x.done; menu(); letters(); } catch (e) { done.disabled = false; alert(e.message); } });
      no.addEventListener("click", async () => { if (!confirm(`Delete the message from ${x.name}? This can't be undone.`)) return; no.disabled = true; try { await mailbox({ action: "delete", id: x.id }); post = post.filter((m) => m !== x); menu(); letters(); } catch (e) { no.disabled = false; alert(e.message); } });
      card.append(el("div", { className: "tools" }, reply, done, no)); box.append(card);
    });
    dock();
  }

  // ---------- section panel ----------
  // ---------- names on the Lights out board: the owner can take any of them off ----------
  async function lights(body) {
    let r; try { r = await fetch("api/lights", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "X-GitHub-Key": key }, body: JSON.stringify(body) }); } catch { throw new Error("The board couldn't be reached. Check your connection."); }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "The board couldn't be opened just now."); return j;
  }
  async function board() {
    const box = $("#panel"), wait = el("p", { className: "none", textContent: "Opening the board…" });
    box.replaceChildren(el("h2", { textContent: "Lights out board" }), el("p", { className: "sub", textContent: "Names people added to the reaction game, fastest first. Taking one off happens straight away." }), wait); dock();
    let items; try { items = (await lights({ action: "list" })).items; } catch (e) { wait.textContent = e.message; return; }
    if (cur.id !== "_lights") return; if (!items.length) { wait.textContent = "Nobody is on the board yet."; return; } wait.remove();
    items.forEach((x, i) => { const no = el("button", { type: "button", className: "btn quiet rm", textContent: "Take off" }), row = el("article", { className: "letter" }, el("p", {}, el("b", { textContent: `${i + 1}. ${x.name}` }), `, ${x.ms} ms, ${new Date(x.at).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}`), el("div", { className: "tools" }, no));
      no.addEventListener("click", async () => { no.disabled = true; try { await lights({ action: "delete", id: x.id }); row.remove(); } catch (e) { no.disabled = false; alert(e.message); } }); box.append(row); });
  }
  function panel() {
    if (cur.id === "_lights") return board();
    if (cur.id === "_post") return letters();
    if (cur.custom) return inbox();
    const box = $("#panel"), s = cur; box.replaceChildren(el("h2", { textContent: s.name })); box.append(el("p", { className: "sub", textContent: s.sub || "" }));
    if (!s.one) { const d = el("div", { className: "fields" }); s.fields.forEach((f) => d.append(field(f, now, f.k, panel))); box.append(d); dock(); return; }
    const list = (now[s.id] = now[s.id] || []);
    const redraw = (i, focus) => { openItem = i; menu(); panel(); const d = $$items()[i]; if (d) (focus ? d.querySelector(focus) || d.querySelector("summary") : d.querySelector("summary")).focus(); };
    const $$items = () => [...box.querySelectorAll(".item")];
    if (!list.length) box.append(el("p", { className: "none", textContent: `Nothing here yet. Add your first ${s.one} below.` }));
    list.forEach((x, i) => {
      const name = () => { const n = s.title(x); return !n || /^undefined|^, |: undefined$/.test(n) ? `New ${s.one}` : n; };
      const label = el("span", { textContent: name() }), sum = el("summary", {}, s.pic && x[s.pic] ? el("img", { src: src(x[s.pic]), alt: "" }) : null, label, el("i", { textContent: "Edit" }));
      const d = el("details", { className: "item", open: i === openItem }, sum), body = el("div", { className: "body" });
      s.fields.forEach((f) => body.append(field(f, x, f.k, () => redraw(i))));
      body.addEventListener("input", () => { label.textContent = name(); });
      const act = (text, fn, cls = "", off = false) => { const b = el("button", { type: "button", className: "btn quiet " + cls, textContent: text, disabled: off }); b.addEventListener("click", fn); return b; };
      const move = (to) => () => { list.splice(to, 0, list.splice(i, 1)[0]); redraw(to); };
      body.append(el("div", { className: "tools" }, act("Move up", move(i - 1), "", i === 0), act("Move down", move(i + 1), "", i === list.length - 1),
        act(`Delete ${s.one}`, () => { if (!confirm(`Delete “${name()}”? It leaves the site when you publish.`)) return; list.splice(i, 1); if (s.id === "posts") keep(); redraw(-1); }, "rm", list.length <= (s.min || 0))));
      d.addEventListener("toggle", () => { if (d.open) openItem = i; else if (openItem === i) openItem = -1; });
      d.append(body); box.append(d);
    });
    const plus = el("button", { type: "button", className: "btn", textContent: `Add ${/^[aeiou]/.test(s.one) ? "an" : "a"} ${s.one}` });
    plus.addEventListener("click", () => { list.unshift(s.make ? s.make() : {}); redraw(0, "input, textarea"); });
    box.append(plus); dock();
  }

  // ---------- checking and publishing ----------
  function fault() {
    for (const s of changedSections()) {
      const rows = s.one ? now[s.id].map((x, i) => [x, i]).filter(([x]) => !(s.id === "posts" && x.draft)) : [[now, -1]];
      for (const [x, i] of rows) for (const f of s.fields) {
        const v = get(x, f.k), empty = Array.isArray(v) ? !v.length : !v || (typeof v === "string" && !v.trim());
        let why = "";
        if (f.need && empty) why = f.type === "tick" ? `Tick the box to confirm: ${f.label.toLowerCase()}.` : `${f.label} is missing.`;
        else if (!empty && (f.type === "link" || f.type === "file") && !/^(https:\/\/[^\s]+\.[^\s]+|#[\w-]+|assets\/[\w./-]+|[\w-]+\.html(#[\w-]*)?)$/.test(v)) why = `${f.label} should start with https://`;
        else if (!empty && f.type === "times" && v.some((x) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(x))) why = "Write each time like 09:30 or 16:30.";
        if (why) return { s, i, f, why: `${s.name}: ${why}` };
      }
    }
    return null;
  }
  function dock(text, cls) {
    const n = changedSections(); $("#dock").hidden = !n.length && !text; if (busy) return;
    say($("#dockMsg"), text || (n.length ? `Not published yet: ${n.map((s) => s.name).join(", ")}` : ""), cls);
    $("#publish").disabled = $("#undo").disabled = !n.length;
  }
  $("#undo").addEventListener("click", () => { if (!confirm("Discard every change you haven't published?")) return; now = copy(was); files.clear(); keep(); openItem = -1; menu(); panel(); });

  async function commit(keys) {
    const h = await head(), edits = h.edits;
    for (const k of keys) {
      if (k === "profile") { edits.profile = edits.profile || {}; for (const p of Object.keys(now.profile)) if (!same(now.profile[p], was.profile[p])) edits.profile[p] = now.profile[p]; }
      else if (k === "posts") {
        const live = pub(now, k), taken = new Set(live.map((p) => p.slug).filter(Boolean)); // a post keeps its address even if the title changes later
        for (const p of live) if (!p.slug) { const s = POST.slug(p.title) || p.id; let v = s, n = 2; while (taken.has(v)) v = `${s}-${n++}`; taken.add((p.slug = v)); }
        edits.posts = live;
      }
      else edits[k] = now[k];
    }
    const text = JSON.stringify(edits, null, 2) + "\n", used = JSON.stringify({ ...now, posts: pub(now, "posts") }), old = JSON.stringify(was).match(/assets\/uploads\/[\w.-]+/g) || [];
    const tree = [{ path: FILE, mode: "100644", type: "blob", content: text }];
    for (const [path, f] of files) if (used.includes(path) && !h.paths.has(path)) tree.push({ path, mode: "100644", type: "blob", sha: (await repo("git/blobs", "POST", { content: f.data, encoding: "base64" })).sha });
    for (const path of new Set(old)) if (!text.includes(path) && h.paths.has(path)) tree.push({ path, mode: "100644", type: "blob", sha: null });
    const t = await repo("git/trees", "POST", { base_tree: h.tree, tree });
    const names = changedSections().map((s) => s.name).join(", ");
    const c = await repo("git/commits", "POST", { message: `Admin: update ${names}`, tree: t.sha, parents: [h.sha] });
    await repo(`git/refs/heads/${BRANCH}`, "PATCH", { sha: c.sha });
    return { text, edits };
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  $("#publish").addEventListener("click", async () => {
    const bad = fault();
    if (bad) {
      cur = bad.s; openItem = bad.i; menu(); panel(); dock(bad.why, "err");
      const node = (bad.i < 0 ? $("#panel") : $("#panel").querySelectorAll(".item")[bad.i]).querySelector(`[data-path="${bad.f.k}"]`); if (node) { node.setAttribute("aria-invalid", "true"); node.focus(); } return;
    }
    busy = true; $("#publish").disabled = $("#undo").disabled = true; $("#desk").inert = true; say($("#dockMsg"), "Publishing…");
    let done;
    try {
      const keys = changedKeys();
      try { done = await commit(keys); } catch (e) { if (e.status !== 422 && e.status !== 409) throw e; done = await commit(keys); } // someone else saved at the same moment
    } catch (e) { busy = false; $("#desk").inert = false; $("#publish").disabled = $("#undo").disabled = false; return say($("#dockMsg"), `Nothing was published. ${e.message}`, "err"); }
    const rest = (now.posts || []).filter((p) => p.draft); saved = done.edits; was = merged(saved); now = copy(was); now.posts = [...rest, ...(now.posts || [])]; keep(); busy = false; $("#desk").inert = false; 
    for (const x of (mail || []).filter((m) => added(m.id))) recs({ action: "published", id: x.id }).then(() => { mail = mail.filter((m) => m !== x); menu(); }, () => {});
    menu(); panel(); dock("Saved. Your site is updating, which usually takes under a minute.");
    for (let i = 0; i < 36; i++) {
      await wait(5000); if (changedSections().length) return;
      try { const r = await fetch(FILE + "?t=" + Date.now(), { cache: "no-store" }); if (r.ok && (await r.text()) === done.text) { const mine = JSON.stringify((now.posts || []).filter((p) => p.draft)); for (const p of [...files.keys()]) if (!mine.includes(p)) files.delete(p); panel(); return dock("Published. Your changes are live.", "good"); } } catch {}
    }
    dock("Saved to GitHub, but the site hasn't updated yet. Check the latest deployment in Vercel.", "err");
  });

  let leaving = false;
  addEventListener("beforeunload", (e) => { if (!leaving && now && (busy || changedSections().length)) e.preventDefault(); });
  const k = store.read(); if (k) signIn(k);
})();
