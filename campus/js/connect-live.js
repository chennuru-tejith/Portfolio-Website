// Campus Connect: talks to the Supabase project. The key below is the public one, made to sit in web pages.
// What each person can read or change is decided by the rules in tools/connect/schema.sql, not here.
(function () {
  const URL = "https://ykvkrnykllnjumqtkksq.supabase.co", KEY = "sb_publishable_snjdqwSbLcRcaTs2j-5xkQ_FsM0bqhV", STORE = "campus-connect-session";
  // The "are you human?" check (Cloudflare Turnstile). Empty means off. To turn it on, paste the public site key here
  // AND put the secret key in Supabase > Authentication > Attack Protection. Both, or nobody can sign in.
  const HUMAN = "";
  let box = null, widget = null, proof = "";
  function human() {
    if (!HUMAN) return null; proof = ""; widget = null; box = document.createElement("div"); box.className = "field"; const mine = box;
    const show = () => { if (box === mine) widget = window.turnstile.render(mine, { sitekey: HUMAN, theme: "dark", callback: (t) => { proof = t; }, "expired-callback": () => { proof = ""; }, "error-callback": () => { proof = ""; } }); };
    if (window.turnstile) requestAnimationFrame(show);
    else { const s = document.createElement("script"); s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; s.onload = show; document.head.append(s); }
    return box;
  }
  const recheck = () => { proof = ""; if (widget !== null) window.turnstile.reset(widget); };
  let me = null; // { id, mail, access, refresh, until }
  const keep = () => { try { me ? localStorage.setItem(STORE, JSON.stringify(me)) : localStorage.removeItem(STORE); } catch {} };
  const WORDS = {
    over_email_send_rate_limit: "Too many codes were sent in the last hour. Try again later.", email_address_not_authorized: "During this test, codes go only to people on the test team.", otp_expired: "That code is wrong or too old. Check it, or ask for a new one.",
    captcha_failed: "The human check didn't pass. Try it again.", over_request_rate_limit: "Too many tries. Wait a few minutes.", 23505: "You've already done that, or they've already asked you.", 42501: "You can't do that.", 23514: "Something is too short, too long or missing.",
  };
  const fail = (d, status) => { const e = new Error(WORDS[d.error_code] || WORDS[d.code] || (/^P0001$/.test(d.code) && d.message) || d.msg || "That didn't work. Try again."); e.status = status; return e; };
  async function call(path, method, body, token) {
    let r; try { r = await fetch(URL + path, { method, headers: { apikey: KEY, "Content-Type": "application/json", Prefer: "return=minimal", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); } catch { throw new Error("No connection. Check your internet and try again."); }
    const t = await r.text(); let d = null; try { d = t ? JSON.parse(t) : null; } catch {} if (!r.ok) throw fail(d || {}, r.status); return d;
  }
  const signed = (d) => { me = { id: d.user.id, mail: d.user.email, access: d.access_token, refresh: d.refresh_token, until: Date.now() + d.expires_in * 1000 }; keep(); };
  const out = () => { const t = me && me.access; me = null; keep(); if (t) call("/auth/v1/logout?scope=local", "POST", null, t).catch(() => {}); };
  const ended = () => { me = null; keep(); const e = new Error("You've been signed out. Sign in again."); e.out = true; return e; };
  let renewing;
  async function token() {
    if (!me) throw ended(); if (me.until - Date.now() > 60000) return me.access;
    renewing = renewing || call("/auth/v1/token?grant_type=refresh_token", "POST", { refresh_token: me.refresh }).then(signed).finally(() => { renewing = null; });
    try { await renewing; } catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 429) throw ended(); throw e; } return me.access;
  }
  const db = async (path, method = "GET", body) => { try { return await call("/rest/v1/" + path, method, body, await token()); } catch (e) { if (e.status === 401) throw ended(); throw e; } };
  const all = (table, order, n = 1000) => db(`${table}?select=*&order=${order}&limit=${n}`), id = (x) => (me && x === me.id ? 0 : x);

  const ask = (r) => ({ id: r.id, from: id(r.sender), to: id(r.receiver), status: r.status, note: r.note }), msg = (m) => ({ id: m.id, r: m.request, from: id(m.sender), text: m.body });

  window.CONNECT = {
    open: ["O.P. Jindal Global University"], mail: () => me && me.mail,
    human, recheck,
    send: async (mail) => { if (HUMAN && !proof) throw new Error("Finish the human check first."); await call("/auth/v1/otp", "POST", { email: mail, create_user: true, ...(proof ? { gotrue_meta_security: { captcha_token: proof } } : {}) }); },
    verify: async (mail, code) => signed(await call("/auth/v1/verify", "POST", { type: "email", email: mail, token: code })),
    back: async () => { try { me = JSON.parse(localStorage.getItem(STORE)); } catch {} if (!me || !me.refresh) { me = null; return false; } await token(); return true; }, out,
    join: (p) => db("profiles", "POST", { id: me.id, adult: true, ...p }), save: (p) => db("profiles?id=eq." + me.id, "PATCH", p),
    post: (p) => db("posts", "POST", { ...p, closes: p.closes || null }), unpost: (n) => db("posts?id=eq." + n, "DELETE"),
    ask: (to, note) => db("requests", "POST", { receiver: to, note }), answer: (n, yes) => db("rpc/answer_request", "POST", { request_id: n, yes }), message: (r, body) => db("messages", "POST", { request: r, body }),
    block: (who) => db("blocks", "POST", { blocked: who }), unblock: () => db("blocks?blocker=eq." + me.id, "DELETE"),
    report: (what, target, reason) => db("rpc/report", "POST", { what, target: String(target), reason }), moderate: (n, action) => db("rpc/moderate", "POST", { report_id: n, action }), leave: async () => { await db("rpc/delete_me", "POST", {}); me = null; keep(); },
    // Every few seconds: only my requests, and messages newer than the last one seen. Everything else is fetched every few minutes, or after a change.
    async peek(S) {
      if (!me) return; if (!S.full || Date.now() - S.full > 180000) return this.sync(S);
      const last = S.messages.reduce((n, m) => Math.max(n, m.id), 0), [requests, messages] = await Promise.all([all("requests", "id.desc"), db(`messages?select=*&order=id&limit=1000&id=gt.${last}`)]);
      if (!me) return; const known = new Set([me.id, ...S.people.map((p) => p.id)]); if (requests.length !== S.asked || requests.some((r) => !known.has(r.sender) || !known.has(r.receiver))) return this.sync(S);
      S.requests = requests.map(ask); S.messages = S.messages.concat(messages.map(msg));
    },
    async sync(S) {
      if (!me) return; // the account was just deleted
      const [people, posts, requests, messages, blocks, mod, reports] = await Promise.all([all("profiles", "created_at.desc"), all("posts", "created_at.desc", 300), all("requests", "id.desc"), all("messages", "id.desc"), all("blocks", "blocked"), all("moderators", "id"), all("reports", "id.desc")]);
      if (!me) return; const mine = people.find((p) => p.id === me.id);
      S.me = mine ? { ...mine, id: 0 } : null; if (mine) S.uni = { name: mine.university, country: mine.country }; if (mine && mine.suspended) { const e = ended(); e.message = "This account is suspended. Ask a moderator."; throw e; }
      S.people = people.filter((p) => p !== mine).map((p) => ({ ...p, uni: [p.university, p.country] })); const known = new Set([me.id, ...S.people.map((p) => p.id)]);
      S.hidden = new Set(posts.filter((p) => p.hidden).map((p) => p.id)); S.posts = posts.filter((p) => known.has(p.author)).map((p) => ({ ...p, by: id(p.author) }));
      S.requests = requests.filter((r) => known.has(r.sender) && known.has(r.receiver)).map(ask); S.asked = requests.length; S.full = Date.now();
      S.messages = messages.reverse().map(msg); S.mine = blocks.length; S.mod = mod.length > 0;
      const seen = new Map(); for (const r of reports.filter((r) => r.status === "open")) { const k = r.kind + r.target, o = seen.get(k); o ? o.people++ : seen.set(k, { id: r.id, kind: r.kind, target: r.target, about: id(r.about), copy: r.copy, reason: r.reason, people: 1 }); } S.reports = [...seen.values()];
    },
  };
})();
