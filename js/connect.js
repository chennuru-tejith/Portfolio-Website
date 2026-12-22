// Campus Connect, demo version. Everything lives in this page's memory: nothing is sent or saved.
// The rules here copy tools/connect/schema.sql, which is what will enforce them when sign-in opens.
(function () {
  const $ = (id) => document.getElementById(id), app = $("app"), say = (t) => { clearTimeout(say.t); $("say").textContent = t; if (t) say.t = setTimeout(() => say(""), 9000); };
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) k.startsWith("on") ? n.addEventListener(k.slice(2), v) : v === true ? n.setAttribute(k, "") : v !== false && v != null && n.setAttribute(k, v); n.append(...kids.flat().filter((x) => x != null && x !== "" && x !== false)); return n; };
  const btn = (text, onclick, cls = "btn quiet") => el("button", { type: "button", class: cls, onclick }, text);
  const KINDS = { internship: "Internship", project: "Project", club: "Club or event", question: "Question" };
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const show = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "long" });

  // ---------- made-up people and posts ----------
  const start = () => ({
    me: null, step: "email", email: "", tab: "posts", kind: "", q: "", pq: "", chat: null, open: null, next: 100,
    people: [
      { id: 1, name: "Ananya (made up)", school: "Business school", year: "4th year", about: "Two finance internships. I got both by writing to people directly.", skills: "Excel, valuation, cold emails", helps: "Finance interviews, CV reviews" },
      { id: 2, name: "Kabir (made up)", school: "Law school", year: "3rd year", about: "Interned at a small disputes firm last summer.", skills: "Legal research, drafting", helps: "Finding a first law internship" },
      { id: 3, name: "Meher (made up)", school: "Design school", year: "2nd year", about: "I make posters and app screens, and I'd like a real client.", skills: "Figma, illustration, branding", helps: "Posters, pitch decks" },
      { id: 4, name: "Rohan (made up)", school: "Economics school", year: "Final year", about: "Spent six months with a policy research team.", skills: "Python, surveys, data cleaning", helps: "Research roles, using data in a dissertation" },
      { id: 5, name: "Sara (made up)", school: "Journalism school", year: "2nd year", about: "I run a small campus podcast.", skills: "Audio editing, interviewing, writing", helps: "Getting published, podcasting" },
      { id: 6, name: "Offer Desk (made up)", school: "Business school", year: "1st year", about: "Guaranteed placements. Fee applies.", skills: "", helps: "" },
    ],
    posts: [
      { id: 1, by: 1, kind: "internship", title: "Finance intern, Tamarind Ledger", body: "Eight weeks on monthly reports and a costing model. They care more about careful Excel work than grades. Ask me what the interview was like.", org: "Tamarind Ledger (made up), Gurugram", pay: "₹15,000 a month", source: "I interned there last summer", closes: day(18) },
      { id: 2, by: 4, kind: "internship", title: "Research assistant, winter break", body: "Cleaning survey data and writing short summaries. It's remote, about 20 hours a week.", org: "Open Fields Research (made up)", pay: "₹8,000 a month", source: "I work with this team now", closes: day(9) },
      { id: 3, by: 3, kind: "project", title: "Looking for someone who can build a simple app", body: "I've designed an app for swapping textbooks between batches. I need one person who can build it. We'd test it with 20 students first." },
      { id: 4, by: 5, kind: "club", title: "Podcast night: tell a five-minute story", body: "Bring a true story and we'll record it. No experience needed. Come and listen if you'd rather not speak.", closes: day(6) },
      { id: 5, by: 2, kind: "question", title: "Is an unpaid law internship ever worth it?", body: "I have one offer with no stipend and rent to pay. How did you decide?" },
      { id: 6, by: 6, kind: "internship", title: "Guaranteed bank internship, pay to book your seat", body: "Seats are nearly full. Send the registration fee today and get your offer letter tomorrow.", org: "A top bank", pay: "Told after joining", source: "Trusted contact", closes: day(1) },
    ],
    requests: [
      { id: 1, from: 3, to: 0, status: "pending", note: "Hi! I saw you're into business. Would you look at the pricing for my textbook app?" },
      { id: 2, from: 0, to: 1, status: "accepted", note: "Could I ask how you prepared for your finance interviews?" },
    ],
    messages: [{ r: 2, from: 1, text: "Sure! Most of it was explaining one Excel model I'd built, line by line." }, { r: 2, from: 0, text: "That helps. Did they give you a test?" }, { r: 2, from: 1, text: "A short one: fix a broken balance sheet in 30 minutes." }],
    blocked: new Set(), hidden: new Set(), reports: [
      { id: 1, kind: "post", target: 6, about: 6, copy: "Guaranteed bank internship, pay to book your seat", reason: "Asks students for money", people: 2 },
      { id: 2, kind: "message", target: 0, about: 6, copy: "Pay by tonight or you lose the seat.", reason: "Pressuring me to pay", people: 1 },
    ],
  });
  let S = start();
  const who = (id) => (id === 0 ? S.me : S.people.find((p) => p.id === id)), gone = (id) => S.blocked.has(id) || (who(id) || {}).suspended;
  const between = (id) => S.requests.find((r) => (r.from === id && r.to === 0) || (r.from === 0 && r.to === id));
  const line = (p) => `${p.school}, ${p.year}`;
  const heading = (t) => el("h2", { tabindex: -1 }, t);

  // ---------- forms ----------
  function field(id, label, o = {}) {
    const { hint, value, tag = "input", options, wide, ...a } = o, inp = el(tag, { id, ...(tag === "input" ? { type: "text" } : {}), ...a, "aria-describedby": hint ? id + "H" : null }, (options || []).map(([v, t]) => el("option", { value: v }, t)));
    inp.value = value ?? (options ? options[0][0] : "");
    return el("div", { class: "field" }, el("label", { for: id }, label), inp, hint && el("p", { class: "hint", id: id + "H" }, hint));
  }
  function wrong(id, text) {
    const i = $(id), e = el("p", { class: "err", id: id + "E" }, text), old = $(id + "E"); if (old) old.remove(); i.setAttribute("aria-invalid", "true"); i.setAttribute("aria-describedby", id + "E"); i.after(e); i.focus();
    i.addEventListener("input", () => { e.remove(); i.removeAttribute("aria-invalid"); $(id + "H") ? i.setAttribute("aria-describedby", id + "H") : i.removeAttribute("aria-describedby"); }, { once: true });
  }
  // checks: [id, shortest, message]; the first problem gets the focus
  const valid = (checks) => { for (const [id, min, text] of checks) { const i = $(id), v = i.type === "checkbox" ? (i.checked ? 9 : 0) : i.value.trim().length; if (v < min) { wrong(id, text); return false; } } return true; };
  const val = (id) => $(id).value.trim();
  const form = (cls, submit, ...kids) => el("form", { class: cls, novalidate: true, onsubmit: (e) => { e.preventDefault(); submit(); } }, ...kids);

  // ---------- sign in ----------
  function signIn() {
    const look = () => { S.me = { id: 0, name: "Demo student", school: "Business school", year: "2nd year", about: "", skills: "Marketing, Excel", helps: "" }; S.tab = "posts"; go(); };
    if (S.step === "code") {
      const code = "482913";
      return el("div", {}, form("gatebox", () => { if (val("code").replace(/\s/g, "") !== code) return wrong("code", "That isn't the code. In this demo it's " + code + "."); S.step = "profile"; draw(true); },
        heading("Enter your code"), el("p", {}, `The real site would email a six-digit code to ${S.email}. No email is sent here. The demo code is ${code}.`), field("code", "Six-digit code", { inputmode: "numeric", autocomplete: "off", maxlength: 7 }),
        el("div", { class: "btns" }, el("button", { class: "btn" }, "Continue"), el("button", { type: "button", class: "textbtn", onclick: () => { S.step = "email"; draw(true); } }, "Use another address"))));
    }
    if (S.step === "profile") return profileForm(null, (p) => { S.me = { id: 0, ...p }; S.tab = "posts"; go(); say("You're in. This is what a new member sees."); });
    return el("div", {}, form("gatebox", () => {
      const v = val("mail").toLowerCase(); if (!/^[a-z0-9._-]+@jgu\.edu\.in$/.test(v)) return wrong("mail", v.includes("+") && v.endsWith("@jgu.edu.in") ? "Leave out the + part. Each inbox gets one account." : "Only addresses ending in @jgu.edu.in can join."); S.email = v; S.step = "code"; draw(true);
    }, heading("Sign in with your JGU email"), field("mail", "JGU email", { type: "email", autocomplete: "off", value: S.email || "demo@jgu.edu.in", hint: "It's a demo, so you don't need your real address. Try a Gmail one to see it refused." }),
      el("div", { class: "btns" }, el("button", { class: "btn" }, "Send me a code"), el("button", { type: "button", class: "textbtn", onclick: look }, "Skip and look around"))));
  }
  function profileForm(p, done) {
    const v = p || {};
    return form("joinbox", () => {
      if (!valid([["pName", 2, "Add your name."], ["pSchool", 2, "Add your school."], ["pYear", 1, "Add your year."], ...(p ? [] : [["pAdult", 1, "Members have to be 18 or over."], ["pRules", 1, "Agree to the rules to join."]])])) return;
      done({ name: val("pName"), school: val("pSchool"), year: val("pYear"), about: val("pAbout"), skills: val("pSkills"), helps: val("pHelps") });
    }, heading(p ? "My profile" : "Your profile"), el("p", { class: "sub" }, "Only signed-in members can see it. Your email address isn't shown."),
      el("div", { class: "pair" }, field("pName", "Name", { value: v.name, maxlength: 60, autocomplete: "off" }), field("pSchool", "School", { value: v.school, maxlength: 80, placeholder: "Business school" }), field("pYear", "Year", { value: v.year, maxlength: 30, placeholder: "2nd year" }), field("pSkills", "Skills", { value: v.skills, maxlength: 200, placeholder: "Excel, design, research" })),
      field("pHelps", "What could you help someone with?", { value: v.helps, maxlength: 200, placeholder: "First internships, CV reviews" }), field("pAbout", "About you", { tag: "textarea", value: v.about, maxlength: 400, hint: "Up to 400 characters. Leave out your phone number and room." }),
      !p && [el("label", { class: "own" }, el("input", { type: "checkbox", id: "pAdult" }), "I'm 18 or over"), el("label", { class: "own" }, el("input", { type: "checkbox", id: "pRules" }), "I'll post only what's true, never ask anyone for money, and stop when someone says no")],
      el("div", { class: "btns" }, el("button", { class: "btn" }, p ? "Save profile" : "Join"), p && btn("Sign out", restart), p && el("button", { type: "button", class: "del", onclick: (e) => { const b = e.currentTarget; if (b.dataset.sure) return restart("Account deleted, with the profile, posts and messages."); b.dataset.sure = 1; b.textContent = "Press again to delete everything"; } }, "Delete my account")));
  }
  function restart(text) { S = start(); location.hash ? history.replaceState(null, "", location.pathname + location.search) : 0; draw(true); say(typeof text === "string" ? text : "Signed out. The demo has started again."); }

  // ---------- report, block, ask ----------
  const toggle = (key) => { S.open = S.open === key ? null : key; draw(); const f = app.querySelector(".inline textarea, .inline input"); if (S.open && f) f.focus(); };
  const reportBox = (key, kind, target, about, copy) => S.open === key && form("inline", () => {
    if (!valid([["why", 3, "Say what's wrong in a few words."]])) return;
    const r = S.reports.find((x) => x.kind === kind && x.target === target && x.copy === copy); let text = "Reported. A moderator will look at it.";
    if (r) { r.people++; if (kind === "post" && r.people >= 3) { S.hidden.add(target); text = "Reported. That's the third report, so the post is hidden until a moderator looks."; } } else S.reports.push({ id: S.next++, kind, target, about, copy, reason: val("why"), people: 1 });
    S.open = null; draw(); say(text);
  }, field("why", "What's wrong with it?", { maxlength: 400, hint: "Only moderators see this. The person isn't told who reported them." }), el("div", { class: "btns" }, el("button", { class: "btn quiet" }, "Send report"), btn("Cancel", () => toggle(key))));
  const askBox = (key, p, about) => S.open === key && form("inline", () => {
    if (!valid([["note", 10, "Write at least a sentence about why you're asking."]])) return;
    const r = { id: S.next++, from: 0, to: p.id, status: "pending", note: val("note") }, run = S; S.requests.push(r); S.open = null; draw(); say(`Request sent to ${p.name}. The chat opens if they say yes.`);
    setTimeout(() => { if (S !== run || gone(p.id)) return; r.status = "accepted"; S.messages.push({ r: r.id, from: p.id, text: "Happy to talk. What would you like to know?" }); S.fresh = r.id; quietly(); say(`${p.name} said yes. The chat is in Messages. (In the demo, everyone says yes.)`); }, 2500);
  }, field("note", `Your note to ${p.name}`, { tag: "textarea", maxlength: 400, value: about ? `Hi, I saw your post "${about}". ` : "", hint: "Say who you are and what you'd like to ask." }), el("div", { class: "btns" }, el("button", { class: "btn quiet" }, "Send request"), btn("Cancel", () => toggle(key))));
  const askButton = (key, p) => { const r = between(p.id); if (!r) return btn("Ask to chat", () => toggle(key)); if (r.status === "accepted") return btn("Open chat", () => { S.chat = r.id; tab("messages"); }); return el("span", { class: "by" }, r.status === "declined" ? "No chat" : r.from === 0 ? "Request sent" : el("button", { type: "button", class: "textbtn", onclick: () => tab("messages") }, "Asked to chat with you")); };
  const reportButton = (key, name) => el("button", { type: "button", class: "del", onclick: () => toggle(key), "aria-label": `Report ${name}` }, "Report");

  // ---------- posts ----------
  function posts() {
    if (S.open === "new") return newPost();
    const list = el("div", {}), count = el("p", { class: "count", role: "status" });
    const fill = () => {
      const q = S.q.toLowerCase(), l = S.posts.filter((p) => !S.hidden.has(p.id) && !gone(p.by) && (!S.kind || p.kind === S.kind) && [p.title, p.body, p.org, who(p.by).name].join(" ").toLowerCase().includes(q));
      count.textContent = l.length ? `${l.length} ${l.length === 1 ? "post" : "posts"}` : "Nothing here yet. Try another word, or post it yourself."; list.replaceChildren(...l.map(post));
    };
    const search = el("input", { type: "search", "aria-label": "Search posts", placeholder: "Search posts", id: "q" }); search.value = S.q; search.addEventListener("input", () => { S.q = search.value; S.open = null; fill(); }); fill();
    return el("div", {}, el("div", { class: "headrow" }, heading("Posts"), btn("Write a post", () => { S.open = "new"; draw(true); })),
      el("div", { class: "filters" }, search, el("div", { class: "kinds", role: "group", "aria-label": "Show" }, [["", "All"], ["internship", "Internships"], ["project", "Projects"], ["club", "Clubs and events"], ["question", "Questions"]].map(([k, t]) => el("button", { type: "button", "data-kind": k || "all", "aria-pressed": String(S.kind === k), onclick: () => { S.kind = k; S.open = null; draw(); app.querySelector(`[data-kind="${k || "all"}"]`).focus(); } }, t)))), count, list);
  }
  function post(p) {
    const a = who(p.by), mine = p.by === 0, facts = [["Company", p.org], ["Pay", p.pay], ["How they know", p.source], [p.kind === "club" ? "Date" : "Apply by", p.closes && show(p.closes)]].filter((x) => x[1]);
    return el("article", { class: "item" }, el("p", { class: "by" }, KINDS[p.kind]), el("h3", {}, p.title), el("p", {}, p.body), facts.length > 0 && el("dl", { class: "kv" }, facts.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v)))), el("p", { class: "by" }, `${mine ? "You" : a.name}, ${line(a)}`),
      el("div", { class: "btns" }, mine ? el("button", { type: "button", class: "del", onclick: () => { S.posts = S.posts.filter((x) => x !== p); draw(true); say("Post deleted."); } }, "Delete post") : [askButton("ask-post-" + p.id, a), reportButton("rep-post-" + p.id, p.title)]), !mine && askBox("ask-post-" + p.id, a, p.title), !mine && reportBox("rep-post-" + p.id, "post", p.id, p.by, p.title));
  }
  function newPost() {
    const extra = el("div", {}), setExtra = () => { const k = $("nKind") ? $("nKind").value : "internship", i = k === "internship"; extra.replaceChildren(...[i && el("div", { class: "pair" }, field("nOrg", "Company and place", { maxlength: 80 }), field("nPay", "Pay", { maxlength: 80, placeholder: "₹10,000 a month, or unpaid" })), i && field("nSource", "How do you know about it?", { maxlength: 120, placeholder: "I interned there" }), (i || k === "club") && field("nCloses", i ? "Apply by (if there's a date)" : "Date", { type: "date", min: day(0) })].filter(Boolean)); };
    const kind = field("nKind", "What is it?", { tag: "select", options: Object.entries(KINDS) }); kind.querySelector("select").addEventListener("change", setExtra); setExtra();
    return form("joinbox", () => {
      const i = val("nKind") === "internship"; if (!valid([["nTitle", 5, "Give it a title of at least five letters."], ["nBody", 10, "Add a sentence or two."], ...(i ? [["nOrg", 2, "Name the company."], ["nPay", 2, "Say what it pays, or write unpaid."], ["nSource", 3, "Say how you know about it."]] : [])])) return;
      const get = (id) => ($(id) ? val(id) : ""); S.posts.unshift({ id: S.next++, by: 0, kind: val("nKind"), title: val("nTitle"), body: val("nBody"), org: get("nOrg"), pay: get("nPay"), source: get("nSource"), closes: get("nCloses") }); S.open = null; S.kind = ""; S.q = ""; draw(true); say("Posted. In the demo, only you can see it.");
    }, heading("Write a post"), kind, field("nTitle", "Title", { maxlength: 100 }), field("nBody", "Details", { tag: "textarea", maxlength: 1500 }), extra, el("div", { class: "btns" }, el("button", { class: "btn" }, "Post it"), btn("Cancel", () => { S.open = null; draw(true); })));
  }

  // ---------- people ----------
  function people() {
    const list = el("div", { class: "people" }), count = el("p", { class: "count", role: "status" });
    const fill = () => { const q = S.pq.toLowerCase(), l = S.people.filter((p) => !gone(p.id) && [p.name, p.school, p.year, p.about, p.skills, p.helps].join(" ").toLowerCase().includes(q)); count.textContent = l.length ? `${l.length} ${l.length === 1 ? "person" : "people"}` : "Nobody matches that yet."; list.replaceChildren(...l.map(person)); };
    const search = el("input", { type: "search", "aria-label": "Search people", placeholder: "Try finance, Figma or podcast", id: "pq" }); search.value = S.pq; search.addEventListener("input", () => { S.pq = search.value; S.open = null; fill(); }); fill();
    return el("div", {}, el("div", { class: "headrow" }, heading("People")), el("div", { class: "filters" }, search), count, list);
  }
  const person = (p) => el("article", { class: "item" }, el("h3", {}, p.name), el("p", { class: "by" }, line(p)), p.about && el("p", {}, p.about), (p.skills || p.helps) && el("dl", { class: "kv" }, p.skills && el("div", {}, el("dt", {}, "Skills"), el("dd", {}, p.skills)), p.helps && el("div", {}, el("dt", {}, "Can help with"), el("dd", {}, p.helps))),
    el("div", { class: "btns" }, askButton("ask-" + p.id, p), reportButton("rep-" + p.id, p.name)), askBox("ask-" + p.id, p), reportBox("rep-" + p.id, "profile", p.id, p.id, [p.name, p.about].join(": ")));

  // ---------- messages ----------
  function messages() {
    const inc = S.requests.filter((r) => r.to === 0 && r.status === "pending" && !gone(r.from)), chats = S.requests.filter((r) => r.status === "accepted" && !gone(r.from || r.to)), cur = chats.find((r) => r.id === S.chat) || chats[0];
    if (cur) S.chat = cur.id; if (cur && S.fresh === cur.id) S.fresh = null;
    const answer = (r, yes) => { r.status = yes ? "accepted" : "declined"; if (yes) S.chat = r.id; const n = who(r.from).name; draw(true); say(yes ? `You can now talk to ${n}.` : `Declined. ${n} can't ask again.`); };
    return el("div", {}, el("div", { class: "headrow" }, heading("Messages")), inc.map((r) => el("article", { class: "item" }, el("h3", {}, `${who(r.from).name} would like to chat`), el("p", { class: "by" }, line(who(r.from))), el("p", {}, r.note), el("div", { class: "btns" }, btn("Accept", () => answer(r, true)), btn("Decline", () => answer(r, false))))),
      cur ? el("div", { class: "chats" }, el("ul", { class: "chatlist", "aria-label": "Chats" }, chats.map((r) => { const m = S.messages.filter((x) => x.r === r.id).pop(); return el("li", {}, el("button", { type: "button", "aria-current": r === cur ? "true" : null, onclick: () => { S.chat = r.id; S.open = null; draw(); $("msg").focus(); } }, el("b", {}, who(r.from || r.to).name), el("span", {}, m ? m.text : r.note))); })), thread(cur)) : el("p", { class: "sub" }, "No chats yet. Ask someone from Posts or People."));
  }
  function thread(r) {
    const p = who(r.from || r.to), all = [{ from: r.from, text: r.note }, ...S.messages.filter((m) => m.r === r.id)], last = all.filter((m) => m.from !== 0).pop(), key = "rep-chat-" + r.id;
    const log = el("div", { class: "log", tabindex: 0, role: "log", "aria-label": `Chat with ${p.name}` }, all.map((m) => el("div", { class: "bubble" + (m.from === 0 ? " mine" : "") }, m.text)));
    requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
    return el("section", { class: "thread" }, el("h3", {}, p.name), log, form("", () => {
      const t = val("msg"); if (!t) return; S.messages.push({ r: r.id, from: 0, text: t }); draw(); $("msg").focus(); const run = S;
      setTimeout(() => { if (S !== run || gone(p.id)) return; S.messages.push({ r: r.id, from: p.id, text: "This is a demo, so I can't really answer. On the real site, a student would." }); quietly(); }, 1500);
    }, field("msg", "Message", { maxlength: 2000, autocomplete: "off" }), el("div", { class: "btns" }, el("button", { class: "btn quiet" }, "Send"), last && el("button", { type: "button", class: "del", onclick: () => toggle(key) }, "Report last message"), el("button", { type: "button", class: "del", onclick: () => { S.blocked.add(p.id); S.chat = null; S.open = null; draw(true); say(`${p.name} is blocked. You can't see each other any more, and they aren't told.`); } }, "Block"))), last && reportBox(key, "message", r.id, p.id, last.text));
  }

  // ---------- moderators ----------
  function reports() {
    const act = (r, how) => { if (r.kind === "post") how === "dismiss" ? S.hidden.delete(r.target) : S.hidden.add(r.target); if (how === "suspend") who(r.about).suspended = true; S.reports = S.reports.filter((x) => x !== r); draw(true); say({ dismiss: "Closed. Nothing was wrong.", hide: "Post hidden.", suspend: `${who(r.about).name} is suspended. Their posts and chats are closed.` }[how]); };
    return el("div", {}, el("div", { class: "headrow" }, heading("Moderator view")), el("p", { class: "sub" }, "On the real site only a few chosen students would see this. It's open in the demo so you can see how reports are handled."),
      S.reports.length ? S.reports.map((r) => el("article", { class: "item" }, el("p", { class: "by" }, `Reported ${r.kind}, by ${r.people} ${r.people === 1 ? "person" : "people"}`), el("h3", {}, who(r.about).name), el("p", {}, `“${r.copy}”`), el("p", {}, `Reason: ${r.reason}`), el("div", { class: "btns" }, r.kind === "post" && btn("Hide post", () => act(r, "hide")), btn("Suspend person", () => act(r, "suspend")), btn("Nothing wrong", () => act(r, "dismiss"))))) : el("p", {}, "No open reports."));
  }

  // ---------- drawing ----------
  const TABS = { posts: ["Posts", posts], people: ["People", people], messages: ["Messages", messages], me: ["My profile", () => profileForm(S.me, (p) => { S.me = { id: 0, ...p }; draw(true); say("Profile saved."); })], reports: ["Moderator view", reports] };
  function draw(focus) {
    say(""); $("intro").hidden = !!S.me;
    if (!S.me) app.replaceChildren(signIn());
    else {
      const n = S.requests.filter((r) => r.to === 0 && r.status === "pending" && !gone(r.from)).length + (S.fresh && S.tab !== "messages" ? 1 : 0);
      app.replaceChildren(el("nav", { class: "cc-nav", "aria-label": "Campus Connect" }, Object.entries(TABS).map(([k, [t]]) => el("a", { href: "#" + k, "aria-current": S.tab === k ? "page" : null }, t, k === "messages" && n > 0 && el("i", {}, ` (${n} new)`)))), TABS[S.tab][1]());
    }
    if (focus) { const h = app.querySelector("h2"); if (h) h.focus({ preventScroll: true }); if (app.getBoundingClientRect().top < 0) app.scrollIntoView(); }
  }
  // A made-up reply arriving must not wipe what someone is typing
  function quietly() {
    const a = document.activeElement, typing = a && a.closest && a.closest("#app form"), id = a && a.id;
    if (!typing) return draw(); if (id !== "msg") { const link = app.querySelector('.cc-nav a[href="#messages"]'); if (link && !link.querySelector("i")) link.append(el("i", {}, " (1 new)")); return; }
    const v = a.value, s = a.selectionStart; draw(); const b = $("msg"); if (b) { b.value = v; b.focus({ preventScroll: true }); b.setSelectionRange(s, s); }
  }
  const tab = (t) => { if (location.hash === "#" + t) { S.tab = t; S.open = null; draw(true); } else location.hash = t; };
  const go = () => { if (location.hash.slice(1) !== S.tab) history.replaceState(null, "", "#" + S.tab); draw(true); };
  addEventListener("hashchange", () => { const t = location.hash.slice(1); if (S.me && TABS[t]) { S.tab = t; S.open = null; draw(true); } });
  draw();
})();
