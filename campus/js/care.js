// Campazz: agreeing to the terms, phone alerts, recent sign-ins, complaints and the numbers. app.js hands over its tools as T.
window.CARE = (T) => {
  const { K, el, btn, icon, say, box, field, form, get, valid, ends, sure, run, title, none, count, date, ago, root, leave, hush, subscribe, canPush } = T;
  const D = () => T.D, day = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  // Change this together with WHEN in tools/connect/make-pages.py, and everyone is asked again
  const TERMS = "terms:2026-12-27", said = (what) => D().agreed.find((a) => a.what === what), out = (h, t) => el("a", { href: h, target: "_blank" }, t);

  // ---------- what we keep and why, before anyone says yes ----------
  const NOTICE = [["Your email address", "to sign you in and work out your university. Other members never see it"], ["Your profile, and what you write or share", "to show to the people you choose"], ["Your requests and chats", "to deliver them. No other member can read them, unless a message is reported"], ["Your sign-ins: the time, device and internet address", "to spot someone else using your account. Kept 180 days"], ["If you leave: your name, email, university and joining date", "for 180 days, because Indian law asks for it. Then they're erased"]];
  const notice = () => el("div", { class: "notice" }, el("h3", {}, "What we keep, and why"), el("ul", {}, NOTICE.map(([a, b]) => el("li", {}, el("b", {}, a), ", ", b, "."))), el("p", { class: "small" }, "You can change your mind at any time: turn things off or delete your account in Settings. The ", out("privacy.html", "privacy page"), " has the rest, and ", out("contact.html", "contact and complaints"), " is where to ask or complain. In India you can also complain to the Data Protection Board."));
  const agree = () => K.agree(TERMS), agreed = () => !!said(TERMS);
  function gate(go) {
    root.replaceChildren(el("div", { class: "page" }, el("main", { tabindex: -1 }, el("h1", {}, "Before you carry on"), el("p", {}, "We've written down more clearly how Campazz works and what it keeps. Please read this and say if you agree."), notice(), el("p", {}, "It also means agreeing to the ", out("terms.html", "terms"), " and the ", out("rules.html", "rules"), ": post only what's true, never ask anyone for money, and stop when someone says no."),
      el("div", { class: "row" }, btn("I agree", async (e) => { e.target.disabled = true; try { await agree(); await go(); } catch (x) { e.target.disabled = false; say(x.message); } }), btn("Sign out", async () => { await hush(); K.out(); leave(); }, "btn alt"), btn("Delete my account", T.goodbye, "text")))));
    root.querySelector("main").focus();
  }
  // Every three months, one card on Home. The three points are the ones the rules name.
  function reminder() {
    const last = Math.max(...["reminder", TERMS].map((w) => (said(w) ? +new Date(said(w).at) : 0))); if (!last || Date.now() - last < 90 * 864e5) return null;
    return el("div", { class: "card todo" }, el("h3", {}, "A short reminder of the rules"), el("ul", { class: "plain" }, el("li", {}, "If you break the ", out("rules.html", "rules"), " or the ", out("terms.html", "terms"), ", we can hide what you posted, or suspend or close your account."), el("li", {}, "If what you post breaks the law, you can be punished under the law."), el("li", {}, "Some crimes, such as sexual offences against children, have to be reported to the authorities.")), btn("Got it", () => run(() => K.agree("reminder"), "Thanks."), "btn alt"));
  }

  // ---------- phone alerts ----------
  async function alertsOn() { const s = await subscribe(), k = s.toJSON().keys; await K.alertsOn({ endpoint: s.endpoint, p256dh: k.p256dh, auth: k.auth }); }
  const alerts = () => el("div", { class: "card" }, el("h3", {}, "Phone alerts"), el("p", { class: "muted" }, D().alerts ? "On. We tell you about your Friday Drop, and when someone wants to connect, says yes or books a time." : canPush() ? "Off. Get told when your Friday Drop arrives, and when someone wants to connect, says yes or books a time. Names and messages are never in the alert." : "This browser can't show alerts. On an iPhone, add Campazz to your home screen first, then open it from there."), D().mod && !D().alerts && el("p", { class: "field" }, el("b", {}, "You're a moderator. "), "Turn this on, so you hear about complaints in time."),
    canPush() && el("div", { class: "row field" }, D().alerts ? btn("Turn off alerts", () => run(async () => { if (!(D().reminder && D().reminder.devices)) await hush(); await K.alertsOff(); }, "Alerts are off."), "text") : btn("Get alerts", () => run(alertsOn, "Alerts are on."), "btn alt")));

  // ---------- where you've signed in ----------
  const device = (a) => { const b = /Edg\//.test(a) ? "Edge" : /OPR\//.test(a) ? "Opera" : /SamsungBrowser/.test(a) ? "Samsung Internet" : /Firefox|FxiOS/.test(a) ? "Firefox" : /Chrome|CriOS/.test(a) ? "Chrome" : /Safari/.test(a) ? "Safari" : "A browser", o = /Android/.test(a) ? "Android" : /iPhone/.test(a) ? "iPhone" : /iPad/.test(a) ? "iPad" : /Windows/.test(a) ? "Windows" : /Mac OS/.test(a) ? "Mac" : /CrOS/.test(a) ? "Chromebook" : /Linux/.test(a) ? "Linux" : ""; return b + (o ? " on " + o : ""); };
  function signins() {
    const list = el("div", {}, btn("Show recent sign-ins", async (e) => { e.target.disabled = true; try { const l = await K.signins(); list.replaceChildren(l.length ? el("ul", { class: "work" }, l.map((x) => el("li", {}, el("div", {}, el("b", {}, device(x.agent)), el("span", { class: "muted" }, day(x.at), x.ip && `, from ${x.ip}`))))) : el("p", { class: "muted" }, "Nothing yet. It starts from today."), el("p", { class: "muted small field" }, "Don't know one of these? Use \u201cSign out everywhere\u201d above, then check nobody else can open your university inbox.")); } catch (x) { e.target.disabled = false; say(x.message); } }, "btn alt"));
    return el("div", { class: "card" }, el("h3", {}, "Where you've signed in"), el("p", { class: "muted" }, "Check that every device is yours."), el("div", { class: "field" }, list));
  }

  // ---------- for moderators ----------
  const KIND = { private: "A private or sexual picture", child: "A child's safety", person: "Someone pretending to be them", content: "Something that breaks the rules or the law", mine: "Their work used without asking", data: "Their personal data", security: "A security problem", other: "Something else" };
  const left = (t) => { const h = (new Date(t) - Date.now()) / 36e5; return h < 0 ? "Late: it was due " + ago(t) + " ago" : h < 1 ? "Less than an hour left" : h < 48 ? `${count(Math.floor(h), "hour")} left` : `${count(Math.floor(h / 24), "day")} left`; };
  function complaints() {
    const l = D().complaints, open = l.filter((c) => !c.decided_at), done = l.filter((c) => c.decided_at); if (!l.length) return null;
    const card = (c) => el("article", { class: "card" }, el("h3", {}, `CZ-${1000 + c.id}: ${KIND[c.kind]}`), el("p", { class: c.decided_at ? "muted small" : new Date(c.due) - Date.now() < 432e5 ? "err" : "muted small" }, c.decided_at ? `Answered on ${day(c.decided_at)}` : left(c.due)), el("p", { class: "field said" }, c.words), c.place && el("p", { class: "muted small field" }, "Where: ", c.place), el("p", { class: "muted small" }, `From ${c.name}, ${c.email}`), c.decided_at ? el("p", { class: "field" }, el("b", {}, "Decision: "), c.decision) : el("div", { class: "row field" }, btn("Write the decision", () => decide(c)), el("a", { class: "btn alt", href: `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(`Your complaint CZ-${1000 + c.id} to Campazz`)}` }, "Email them")));
    return [el("h3", { class: "head" }, open.length ? `Complaints to answer (${open.length})` : "Complaints"), open.map(card), done.length > 0 && el("details", { class: "card" }, el("summary", {}, `${count(done.length, "complaint")} answered`), done.map(card))];
  }
  function decide(c) { const d = box(`Answer CZ-${1000 + c.id}`, form(async (f) => { if (!valid(f, [["dSay", 10, "Say what you decided and why."]])) return; if (await run(() => K.decide(c.id, get(f, "dSay")), "Saved. Email them too, so they know.")) d.close(); }, {}, el("p", { class: "muted" }, "Do what's needed first, such as hiding the post. The person can read this on the contact page with their number, and you can't change it later."), field("dSay", "What did you decide, and why?", { tag: "textarea", maxlength: 2000 }), ends(() => d, "Save the decision"))); }
  function numbers() {
    if (!D().mod) return T.home(); const spot = el("div", {}, el("p", { class: "muted" }, "Counting")); const one = (n, t) => el("div", {}, el("dt", {}, t), el("dd", {}, String(n)));
    K.numbers().then((n) => spot.replaceChildren(el("div", { class: "card" }, el("h3", {}, "People"), el("dl", { class: "facts" }, one(n.people, "Members"), one(n.new, "Joined in the last 7 days"), one(n.active, "Opened it in the last 7 days"), one(n.done, "Have added something they've done"))), el("div", { class: "card" }, el("h3", {}, "Talking"), el("dl", { class: "facts" }, one(n.chats, "Chats opened"), one(n.messages, "Messages in 7 days"), one(n.posts, "Posts in 7 days"))), el("div", { class: "card" }, el("h3", {}, "Friday Drop"), el("dl", { class: "facts" }, one(n.drop, "In for the next one"), one(n.dropped, "Pairs made so far"), one(n.met, "Both said yes")))), (e) => spot.replaceChildren(el("p", { class: "err" }, e.message)));
    return [title("How it's going"), el("p", { class: "muted head" }, "Only moderators see this. Counts only, never names."), spot];
  }
  return { notice, agree, agreed, gate, reminder, alerts, signins, complaints, late: () => D().complaints.filter((c) => !c.decided_at).length, screens: { numbers } };
};
