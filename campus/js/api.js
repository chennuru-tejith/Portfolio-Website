// Campazz: talks to the Supabase project. The key below is the public one, made to sit in web pages.
// What each person can read or change is decided by the rules in tools/connect/the .sql files, not here.
(function () {
  const BASE = "https://ykvkrnykllnjumqtkksq.supabase.co", KEY = "sb_publishable_snjdqwSbLcRcaTs2j-5xkQ_FsM0bqhV", STORE = "campazz-session";
  // The countries that can join. The database decides (app.open_to in tools/connect/india.sql); this only gives a helpful answer sooner. Empty means every country on the list.
  const OPEN = ["India"];
  // Which university an address belongs to. The database checks this again with its own copy of the list.
  let list; const load = () => (list = list || fetch("/data/universities.json").then((r) => { if (!r.ok) throw 0; return r.json(); }).then((d) => { const m = new Map(); for (const [land, unis] of Object.entries(d)) for (const [name, domains] of Object.entries(unis)) for (const x of domains.split(" ")) m.set(x, OPEN.length && !OPEN.includes(land) ? { closed: name } : name); return m; }).catch(() => { list = null; throw new Error("The university list didn't load. Check your connection and try again."); }));
  async function university(mail) { const m = await load(); for (let d = mail.split("@")[1] || ""; d.includes("."); d = d.slice(d.indexOf(".") + 1)) if (m.has(d)) return m.get(d); return null; }
  // The "are you human?" check (Cloudflare Turnstile). Empty means off. To turn it on, paste the public site key here
  // AND put the secret key in Supabase > Authentication > Attack Protection. Both, or nobody can sign in.
  const HUMAN = "";
  // Asking a company to confirm a job needs our own email address. Turn on when the steps in tools/connect/README.md are done.
  const COMPANY = false;

  // ---------- human check ----------
  let box = null, widget = null, proof = "";
  function human() {
    if (!HUMAN) return null;
    proof = ""; widget = null; box = document.createElement("div"); const mine = box;
    const show = () => { if (box === mine) widget = window.turnstile.render(mine, { sitekey: HUMAN, callback: (t) => { proof = t; }, "expired-callback": () => { proof = ""; }, "error-callback": () => { proof = ""; } }); };
    if (window.turnstile) requestAnimationFrame(show);
    else { const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.onload = show; document.head.append(s); }
    return box;
  }
  const recheck = () => { proof = ""; if (widget !== null) window.turnstile.reset(widget); };

  // ---------- requests ----------
  const WORDS = {
    over_email_send_rate_limit: "Too many codes were sent in the last hour. Try again later.",
    email_address_not_authorized: "Sign-ups aren't open to everyone yet. For now, codes go only to the launch team.",
    otp_expired: "That code is wrong or too old. Check it, or ask for a new one.",
    captcha_failed: "The human check didn't pass. Try it again.",
    over_request_rate_limit: "Too many tries. Wait a few minutes.",
    23505: "You've already done that, or they've already asked you.", 42501: "You can't do that.", 23514: "Something is too short, too long or missing.",
  };
  const fail = (d, status) => { const e = new Error(WORDS[d.error_code] || WORDS[d.code] || (d.code === "P0001" && d.message) || d.msg || "That didn't work. Try again."); e.status = status; return e; };
  async function call(path, method, body, token, raw) {
    const headers = { apikey: KEY, ...(raw ? { "Content-Type": raw } : { "Content-Type": "application/json", Prefer: "return=minimal" }), ...(token ? { Authorization: "Bearer " + token } : {}) };
    let r; try { r = await fetch(BASE + path, { method, headers, body: raw ? body : body ? JSON.stringify(body) : undefined }); } catch { throw new Error("No connection. Check your internet and try again."); }
    const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch {}
    if (!r.ok) throw fail(d || {}, r.status); return d;
  }

  // ---------- session ----------
  let cvOn; // is CV reading switched on?
  const ASKED = STORE + "-asked";
  let me = null; // { id, mail, access, refresh, until }
  const keep = () => { try { me ? localStorage.setItem(STORE, JSON.stringify(me)) : localStorage.removeItem(STORE); } catch {} };
  const signed = (d) => { me = { id: d.user.id, mail: d.user.email, access: d.access_token, refresh: d.refresh_token, until: Date.now() + d.expires_in * 1000 }; keep(); try { localStorage.removeItem(ASKED); } catch {} };
  const ended = (text) => { me = null; urls.clear(); keep(); const e = new Error(text || "You've been signed out. Sign in again."); e.out = true; return e; };
  let renewing;
  async function token() {
    if (!me) throw ended(); if (me.until - Date.now() > 60000) return me.access;
    renewing = renewing || call("/auth/v1/token?grant_type=refresh_token", "POST", { refresh_token: me.refresh }).then(signed).finally(() => { renewing = null; });
    try { await renewing; } catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) throw ended(); throw e; }
    return me.access;
  }
  const authed = async (path, method, body, raw) => { try { return await call(path, method, body, await token(), raw); } catch (e) { if (e.status === 401) throw ended(); throw e; } };
  const db = (path, method = "GET", body) => authed("/rest/v1/" + path, method, body), rpc = (name, body = {}) => db("rpc/" + name, "POST", body);
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const all = (table, order, n = 1000, where = "") => db(`${table}?select=*&order=${order}&limit=${n}${where}`);

  // ---------- photos: private, so each needs a short-lived link ----------
  const urls = new Map();
  async function links(paths) {
    const want = [...new Set(paths)].filter((p) => !(urls.get(p) && urls.get(p).until > Date.now()));
    if (want.length) for (const x of (await authed("/storage/v1/object/sign/photos", "POST", { expiresIn: 3600, paths: want })) || []) if (x.signedURL) urls.set(x.path, { url: BASE + "/storage/v1" + x.signedURL, until: Date.now() + 3000000 });
    return (p) => (urls.get(p) || {}).url;
  }
  async function upload(blob) { const path = `${me.id}/${crypto.randomUUID()}.jpg`; await authed("/storage/v1/object/photos/" + path, "POST", blob, "image/jpeg"); return path; }
  const erase = (paths) => (paths.length ? authed("/storage/v1/object/photos", "DELETE", { prefixes: paths }) : null);

  window.CAMPAZZ = {
    COMPANY, human, recheck, me: () => me && me.id, mail: () => me && me.mail, links, upload, erase,
    university,
    async send(mail) { if (HUMAN && !proof) throw new Error("Finish the human check first."); await call("/auth/v1/otp", "POST", { email: mail, create_user: true, ...(proof ? { gotrue_meta_security: { captcha_token: proof } } : {}) }); try { localStorage.setItem(ASKED, JSON.stringify({ mail: mail.toLowerCase(), at: Date.now() })); } catch {} },
    asked() { try { const a = JSON.parse(localStorage.getItem(ASKED)); return a && Date.now() - a.at < 1800000 ? a : null; } catch { return null; } }, forget() { try { localStorage.removeItem(ASKED); } catch {} }, // a phone often reloads the page while you read the email
    // The email may hold a link instead of a code. It comes back here with the sign-in after the #, which is taken out of the address bar at once.
    async fromLink() {
      const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search), access = h.get("access_token"), bad = h.get("error_code") || h.get("error") || q.get("error_code") || q.get("error");
      if (!access && !bad) return null; history.replaceState(null, "", location.pathname);
      if (!access) return { error: "That link has been used already or is too old. Type your email and we'll send a new one." };
      let u; try { u = await call("/auth/v1/user", "GET", null, access); } catch (e) { return { error: e.status ? "That link has been used already or is too old. Type your email and we'll send a new one." : e.message }; }
      let asked = null; try { asked = JSON.parse(localStorage.getItem(ASKED)); } catch {}
      // asked for on this device in the last hour? If not, the person has to say yes, so nobody can be signed in to someone else's account by a link they were sent
      return { mail: u.email, sure: !!asked && asked.mail === String(u.email).toLowerCase() && Date.now() - asked.at < 3600000, accept: () => signed({ user: u, access_token: access, refresh_token: h.get("refresh_token"), expires_in: Number(h.get("expires_in")) || 3600 }) };
    },
    onSignIn: (go) => addEventListener("storage", (e) => { if (e.key === STORE && e.newValue && !me) go(); }),
    verify: async (mail, code) => signed(await call("/auth/v1/verify", "POST", { type: "email", email: mail, token: code })),
    async back() { try { me = JSON.parse(localStorage.getItem(STORE)); } catch {} if (!me || !me.refresh) { me = null; return false; } await token(); return true; },
    out() { const t = me && me.access; me = null; urls.clear(); keep(); if (t) call("/auth/v1/logout?scope=local", "POST", null, t).catch(() => {}); },

    join: (p) => db("profiles", "POST", { id: me.id, adult: true, ...p }), save: (p) => db("profiles?id=eq." + me.id, "PATCH", p),
    addWork: (x) => db("experiences", "POST", x), dropWork: (n) => db("experiences?id=eq." + n, "DELETE"),
    confirm: (n) => db("confirmations", "POST", { experience: n }), unconfirm: (n) => db(`confirmations?experience=eq.${n}&member=eq.${me.id}`, "DELETE"), askConfirm: (n, who) => rpc("ask_confirm", { exp: n, who }),
    // sprints and the daily reminder
    reportSprint: (n, reason) => rpc("report_sprint", { target: n, reason }), startSprint: (x) => rpc("start_sprint", x), joinSprint: (n) => rpc("join_sprint", { target: n }), hideSprint: (n, hide) => rpc("moderate_sprint", { report_id: n, hide }), pushKey: () => rpc("push_key"), setReminder: (minute, zone, endpoint) => rpc("set_reminder", { minute, zone, endpoint }), stopReminder: () => rpc("stop_reminder"),
    askCompany: (experience, email) => authed("/functions/v1/ask-company", "POST", { experience, email }), question: (link) => call("/rest/v1/rpc/company_question", "POST", { link }), reply: (link, answer) => call("/rest/v1/rpc/company_answer", "POST", { link, answer }),
    cvOn: () => (cvOn = cvOn || call("/functions/v1/read-cv", "GET").then((d) => !!d.on, () => { cvOn = null; return false; })), readCv: (text) => authed("/functions/v1/read-cv", "POST", { text }),
    review: (x) => db("reviews", "POST", x), unreview: (n) => db("reviews?id=eq." + n, "DELETE"),
    post: (p) => db("posts", "POST", { ...p, closes: p.closes || null }), unpost: (n) => db("posts?id=eq." + n, "DELETE"),
    like: (n, on) => (on ? db("reactions", "POST", { post: n }) : db(`reactions?post=eq.${n}&member=eq.${me.id}`, "DELETE")),
    keep: (n, on) => (on ? db("saves", "POST", { post: n }) : db(`saves?post=eq.${n}&member=eq.${me.id}`, "DELETE")),
    comments: (n) => all("comments", "id", 300, "&post=eq." + n), comment: (n, body) => db("comments", "POST", { post: n, body }), uncomment: (n) => db("comments?id=eq." + n, "DELETE"),
    ask: (to, note) => db("requests", "POST", { receiver: to, note }), answer: (n, yes) => rpc("answer_request", { request_id: n, yes }), message: (r, body) => db("messages", "POST", { request: r, body }),
    // circles, teams, and what people are working on
    enterCircle: (c) => db("circle_members", "POST", { circle: c }), exitCircle: (c) => db(`circle_members?circle=eq.${c}&member=eq.${me.id}`, "DELETE"), openCircle: (name, about) => rpc("open_circle", { name, about }), closeCircle: (circle) => rpc("close_circle", { circle }),
    joinTeam: (post, note) => db("joins", "POST", { post, note }), unjoin: (n) => db("joins?id=eq." + n, "DELETE"), answerJoin: (n, yes) => rpc("answer_join", { join_id: n, yes }), fillTeam: (n, filled) => db("posts?id=eq." + n, "PATCH", { filled }),
    start: (circle, title) => db("journeys", "POST", { circle, title }), finish: (n, day) => db("journeys?id=eq." + n, "PATCH", { ended: day }), stop: (n) => db("journeys?id=eq." + n, "DELETE"),
    log: (journey, day, line, stuck) => db("days", "POST", { journey, day, line, stuck }), relog: (n, line, stuck) => db("days?id=eq." + n, "PATCH", { line, stuck }), cheer: (n, on) => (on ? db("cheers", "POST", { day: n }) : db(`cheers?day=eq.${n}&member=eq.${me.id}`, "DELETE")),
    // free to talk, saved answers, team rooms, interviews
    offerTalk: (x) => rpc("offer_talk", x), takeSlot: (offer, n, question) => rpc("take_slot", { offer, n, question }), dropSlot: (booking) => rpc("drop_slot", { booking }), cancelTalk: (offer) => rpc("cancel_talk", { offer }),
    keepAnswer: (x) => rpc("keep_answer", x), agreeAnswer: (id, named) => rpc("agree_answer", { id, named }), dropAnswer: (id) => rpc("drop_answer", { id }), suggest: (to, goal) => authed("/functions/v1/ask-help", "POST", { to, goal }), reportAI: (words, reason) => rpc("report_ai", { words, reason }),
    room: async (post) => (await all("room", "id.desc", 300, "&post=eq." + post)).reverse(), toRoom: (post, body) => db("room", "POST", { post, body }), leaveTeam: (post) => rpc("leave_team", { post }), setDue: (n, due) => db("posts?id=eq." + n, "PATCH", { due }),
    addInterview: (x) => db("interviews", "POST", x), dropInterview: (n) => db("interviews?id=eq." + n, "DELETE"), reportItem: (what, target, reason) => rpc("report_item", { what, target, reason }), moderateItem: (n, hide) => rpc("moderate_item", { report_id: n, hide }),
    // the Friday Drop, and a copy of your own data
    joinDrop: (seats) => rpc("join_drop", { seats }), leaveDrop: () => rpc("leave_drop"), answerDrop: (id, yes, hello) => rpc("answer_drop", { id, yes, hello }), myData: () => rpc("my_data"),
    // agreeing, alerts, sign-ins, complaints
    look: () => rpc("look"), agree: (what) => rpc("agree", { what }), here: () => rpc("here"), signins: () => rpc("my_signins"), alertsOn: (x) => rpc("alerts_on", x), alertsOff: () => rpc("alerts_off"), decide: (id, decision) => rpc("decide_complaint", { id, decision }), numbers: () => rpc("numbers"),
    complain: async (x) => call("/rest/v1/rpc/complain", "POST", x, me ? await token().catch(() => null) : null), complaintState: (ticket, email) => call("/rest/v1/rpc/complaint_state", "POST", { ticket, email }),
    outAll: async () => { await authed("/auth/v1/logout?scope=global", "POST"); me = null; urls.clear(); keep(); },
    older: (c) => all("posts", "created_at.desc", 200, "&circle=eq." + c),
    block: (who) => db("blocks", "POST", { blocked: who }), unblock: () => db("blocks?blocker=eq." + me.id, "DELETE"), seen: () => rpc("seen_notices"),
    report: (what, target, reason) => rpc("report", { what, target: String(target), reason }), moderate: (n, action) => rpc("moderate", { report_id: n, action }),
    async leave() {
      const own = await authed("/storage/v1/object/list/photos", "POST", { prefix: me.id, limit: 1000 }); await erase((own || []).map((o) => `${me.id}/${o.name}`));
      await rpc("delete_me"); me = null; urls.clear(); keep();
    },

    // Everything the signed-in person can see
    async load() {
      const [people, work, posts, stats, asks, messages, blocks, mod, reports, notices, proofs, reality, circles, joined, teams, joins, working, days, counts, companies, sprints, sprintCounts, sprintWork, mineAll, reminder, talks, answers, team, notes, drop, drops, agreed, alerts, complaints] = await Promise.all([all("profiles", "created_at.desc"), all("experiences", "id.desc"), all("posts", "created_at.desc", 300), rpc("post_stats"), all("requests", "id.desc"), all("messages", "id.desc"), all("blocks", "blocked"), all("moderators", "id"), all("reports", "id.desc"), all("notices", "id.desc", 100), rpc("proofs"), rpc("reality"), all("circles", "created_at"), all("circle_members", "circle"), rpc("teams"), all("joins", "id.desc"), rpc("working"), all("days", "day.desc", 500, "&member=eq." + me.id), rpc("circle_stats"), rpc("companies"), all("sprints", "starts.desc", 200), rpc("sprint_stats", { d: day() }), rpc("sprint_work"), all("journeys", "id.desc", 300, "&member=eq." + me.id), rpc("my_reminder"), rpc("talks"), rpc("answers_list"), rpc("team_people"), rpc("interview_notes"), rpc("drop_state"), rpc("my_drops"), rpc("my_agreements"), rpc("my_alerts"), rpc("complaints_list")]);
      if (!me) throw ended(); const mine = people.find((p) => p.id === me.id); if (mine && mine.suspended) throw ended("This account is suspended. To appeal, use the contact link on the Rules page.");
      const inSprint = new Map(sprintWork.map((x) => [x.id, sprints.find((y) => y.id === x.sprint)])); for (const w of working) if (!w.circle) w.circle = (inSprint.get(w.id) || {}).circle || null;
      return { mine, people: new Map(people.filter((p) => !p.suspended || mod.length).map((p) => [p.id, p])), work, posts, stats: new Map(stats.map((s) => [s.post, s])), asks, messages: messages.reverse(), blocks: blocks.length, mod: mod.length > 0, reports: reports.filter((r) => r.status === "open"), notices, proof: new Map(proofs.map((x) => [x.experience, x])), reality, circles, joined: new Set(joined.map((x) => x.circle)), teams: new Map(teams.map((x) => [x.post, x.taken])), joins, working, days, sprints: sprints.map((x) => ({ ...x, ...(sprintCounts.find((y) => y.sprint === x.id) || {}) })), sprintOf: new Map([...sprintWork, ...mineAll.filter((x) => x.sprint)].map((x) => [x.id, x.sprint])), mySprints: new Set(mineAll.map((x) => x.sprint).filter(Boolean)), reminder: reminder[0] || null, talks, answers, team, notes, drop: drop[0] || { joined: false, seats: 0, paused: false, people: 0 }, drops, agreed, alerts, complaints, company: new Map(companies.map((x) => [x.experience, x])), counts: new Map(counts.map((x) => [x.circle, x])) };
    },
    // Every few seconds: only what's new
    async peek(D) {
      const last = D.messages.reduce((n, m) => Math.max(n, m.id), 0), top = D.posts.reduce((n, p) => Math.max(n, p.id), 0);
      const [asks, messages, notices, joins, fresh] = await Promise.all([all("requests", "id.desc"), all("messages", "id", 1000, "&id=gt." + last), all("notices", "id.desc", 100), all("joins", "id.desc"), db(`posts?select=id,author&order=id.desc&limit=50&id=gt.${top}`)]);
      if (!me) throw ended(); return { asks, messages, notices, joins, fresh: fresh.length };
    },
  };
})();
