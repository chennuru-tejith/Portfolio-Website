// Campazz: the Friday Drop. One person a week, and neither side learns what the other answered unless both say yes. app.js hands over its tools as T.
window.DROP = (T) => {
  const { K, el, btn, icon, say, box, field, form, get, valid, ends, sure, menu, run, who, link, avatar, between, line, away, deed, title, none, local, count, label, reportBox, block, works, lower, goalBox, doneBox } = T;
  const D = () => T.D, first = (p) => p.name.split(" ")[0], opened = (d) => d.said !== null || !!local.get("drops")[d.id];
  // Every Friday at 14:30 UTC, which is 8 pm in India. Everyone sees it in their own time.
  const next = () => { const n = new Date(), d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + ((5 - n.getUTCDay() + 7) % 7), 14, 30)); if (d <= n) d.setUTCDate(d.getUTCDate() + 7); return d; };
  const clock = (d) => d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }).replace(":00", ""), day = (d) => d.toLocaleDateString("en-GB", { weekday: "long" }), at = () => `${day(next())} at ${clock(next())}`;
  const left = () => { const h = Math.floor((next() - Date.now()) / 36e5); return h < 1 ? "less than an hour" : h < 48 ? count(h, "hour") : count(Math.round(h / 24), "day"); };
  const until = (d) => { const u = new Date(new Date(d.until) - 1000); return `${day(u)} at ${clock(new Date(d.until))}`.replace(/ at (0|12) ?am$/i, " night"); };
  const live = () => D().drops.filter((d) => who(d.other) && new Date(d.until) > new Date()), open = (d) => { const s = local.get("drops"); s[d.id] = 1; local.set("drops", s); };

  function why(d, p) {
    const w = d.experience && D().work.find((x) => x.id === d.experience), mineIs = D().mine.goals;
    if (d.peer) return [el("p", { class: "lede" }, "Nobody here has done this yet, but ", el("b", {}, first(p)), " wants to do it too."), el("dl", { class: "facts" }, el("div", {}, el("dt", {}, "You want to"), el("dd", {}, mineIs)), el("div", {}, el("dt", {}, first(p) + " wants to"), el("dd", {}, p.goals)))];
    if (d.guiding) return [el("p", { class: "lede" }, "You've already done what ", el("b", {}, first(p)), " wants to do."), el("dl", { class: "facts" }, p.goals && el("div", {}, el("dt", {}, first(p) + " wants to"), el("dd", {}, p.goals)), w && el("div", {}, el("dt", {}, "You've done"), el("dd", {}, deed(w))))];
    return [el("p", { class: "lede" }, el("b", {}, first(p)), " has already done something like what you want to do."), el("dl", { class: "facts" }, mineIs && el("div", {}, el("dt", {}, "You want to"), el("dd", {}, mineIs)), w && el("div", {}, el("dt", {}, first(p) + " did"), el("dd", {}, deed(w)))), w && el("p", { class: "field" }, label(w, true))];
  }
  function yesBox(d, p) {
    const f0 = form(async (f) => { if (d.asks && !valid(f, [["hello", 10, "Write one real question, so you both know where to start."]])) return; let met = false;
      if (await run(async () => { met = await K.answerDrop(d.id, true, get(f, "hello")); }, `You said yes. We'll tell you if ${first(p)} does too.`, () => { const r = met && between(p.id); if (r) location.hash = "chat/" + r.id; })) { w.close(); if (met) say(`${first(p)} said yes too. Say hello.`); }
    }, {}, el("p", { class: "muted" }, `${first(p)} sees this only if you both say yes.`), field("hello", d.asks ? "What's the first thing you'll ask?" : "Say hello (if you like)", { tag: "textarea", maxlength: 300, placeholder: d.asks ? "What do you wish you'd known before you started?" : "Happy to talk about it. Evenings are best." }), ends(() => w, "Say yes"));
    const w = box(`Talk with ${first(p)}`, f0); f0.querySelector("#hello").focus();
  }
  function card(d) {
    const p = who(d.other); if (!p) return null; const over = new Date(d.until) <= new Date();
    if (!opened(d) && !over) return el("section", { class: "card sealed" }, el("div", { class: "flap", "aria-hidden": "true" }, icon("gift")), el("h3", {}, d.guiding ? "Someone wants to do what you've done" : "Your Friday Drop is here"), el("p", {}, `One person, picked for you. Open it before ${until(d)}.`), btn("Open it", (e) => { open(d); const c = card(d); c.classList.add("reveal"); e.target.closest(".sealed").replaceWith(c); T.fill(c); c.querySelector("h3").focus(); }, "btn gold"));
    const r = between(p.id), body = d.met ? [el("p", { class: "proof yes field" }, icon("tick"), "You both said yes"), el("div", { class: "row field" }, r && r.status === "accepted" && el("a", { class: "btn", href: "#chat/" + r.id }, "Open the chat"), btn("Share this", () => share(true), "btn alt"))]
      : over ? el("p", { class: "muted field" }, d.said === false ? "You passed on this one." : "This one didn't happen. There's another on Friday.")
      : d.said === true ? el("p", { class: "field" }, el("b", {}, "You said yes. "), `If ${first(p)} does too, a chat opens. This closes on ${until(d)}.`)
      : d.said === false ? el("p", { class: "muted field" }, `You passed. ${first(p)} isn't told.`)
      : [el("div", { class: "row field" }, btn("Say yes", () => yesBox(d, p)), btn("Not this time", () => sure("Pass on this one?", `${first(p)} isn't told. You'll get someone else on Friday.`, "Pass", () => run(() => K.answerDrop(d.id, false, ""), "Passed. See you on Friday.")), "btn alt")), el("p", { class: "muted small field" }, `${first(p)} finds out only if you both say yes. Answer before ${until(d)}.`)];
    return el("section", { class: "card dropped" }, el("div", { class: "person" }, avatar(p, "", link(p.id)), el("div", {}, el("h3", { tabindex: -1 }, el("a", { class: "name", href: link(p.id) }, p.name)), el("p", { class: "muted small" }, line(p), away(p) && ", " + away(p))), menu("More about " + p.name, [["Report profile", () => reportBox("profile", p.id, "this profile")], ["Block " + first(p), () => block(p)]])), why(d, p), body);
  }

  function joinBox() {
    const s = D().drop, has = works(D().mine.id).length > 0, goal = !!D().mine.goals; if (!goal && !has) return goalBox();
    const opts = [...(goal ? [["0", "No, just find me someone"]] : []), ...(has ? [["1", "Yes, 1 student a week"], ["2", "Yes, up to 2 a week"], ["3", "Yes, up to 3 a week"]] : [])];
    const d = box(s.joined && !s.paused ? "Your Friday Drop" : "Get the Friday Drop", form(async (f) => { if (await run(() => K.joinDrop(Number(get(f, "seats"))), `You're in. See you ${at()}.`, () => { location.hash = "drop"; })) d.close(); }, {},
      el("p", { class: "muted" }, goal ? ["We'll look for someone who has done this: ", el("b", {}, D().mine.goals)] : "You haven't said what you want to do, so you'll only be given students who want to do what you've done."),
      field("seats", "Would you also talk to a student who wants to do what you've done?", { tag: "select", options: opts, value: String(s.joined ? s.seats : has ? 1 : 0), hint: has ? "You can still say no to anyone." : "Add something you've done to your profile, and you can help someone too." }),
      el("p", { class: "muted small field" }, "The person you're given sees your profile. Miss two in a row and we pause it for you."), ends(() => d, "Count me in")));
    const i = d.querySelector("#seats"); if (![...i.options].some((o) => o.value === i.value)) i.selectedIndex = 0; i.focus();
  }
  // A calendar entry every Friday, so nobody needs another app's permission to be reminded
  function calendar() {
    const z = (x) => x.toISOString().replace(/[-:]|\.\d+/g, ""), n = next(), text = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Campazz//EN", "BEGIN:VEVENT", "UID:friday-drop@campazz", "DTSTAMP:" + z(new Date()), "DTSTART:" + z(n), "DTEND:" + z(new Date(+n + 9e5)), "RRULE:FREQ=WEEKLY;BYDAY=FR", "SUMMARY:Open your Friday Drop on Campazz", "DESCRIPTION:" + location.origin + "/#drop", "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", "DESCRIPTION:Your Friday Drop is here", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    T.M.save(new Blob([text], { type: "text/calendar" }), "friday-drop.ics");
  }
  const share = (met) => T.M.pictureBox({ title: "Share the Friday Drop", hint: "A picture for your WhatsApp Status or Instagram story. It never names the person you were given.", what: () => (met ? { text: "Campazz found me someone who has already done what I want to do", ask: "Who will you get on Friday?" } : { text: `${at()}, I get one person who has already done what I want to do`, ask: "Who will you get?" }), file: "friday-drop.png", text: `The Friday Drop on Campazz: ${location.origin}/` });

  // One line on Home, or the Drop itself when there's something to answer
  function home() {
    const s = D().drop, l = live().filter((d) => d.said === null); if (l.length) return l.map(card); const row = (h, t) => el("a", { class: "past card", href: "#drop" }, icon("gift"), el("span", {}, el("b", {}, h), el("br"), t));
    if (live().some((d) => d.met && !(D().messages.some((m) => m.request === (between(d.other) || {}).id && m.sender === D().mine.id)))) return row("You both said yes", "Open the Friday Drop to say hello");
    return s.joined && !s.paused ? row(`Next Friday Drop in ${left()}`, `${at()}, one person picked for you`) : D().mine.goals || works(D().mine.id).length ? row(s.paused ? "Your Friday Drop is paused" : "Get the Friday Drop", s.paused ? "You missed two in a row. Turn it back on" : "Every Friday, one person picked for you") : null;
  }
  function drop() {
    const s = D().drop, on = s.joined && !s.paused, now = live(), old = D().drops.filter((d) => who(d.other) && !now.includes(d) && d.met);
    return [el("div", { class: "asker" }, el("h2", { tabindex: -1 }, "The Friday Drop"), el("p", {}, `Every ${at()}, you get one person who has already done what you want to do. If you both say yes, you talk.`),
        el("div", { class: "row" }, el("span", {}, s.people > 1 ? `${s.people} people are in` : on ? "You're the first one in" : s.people ? "One person is in" : "Be the first one in"), on ? btn("Change", joinBox, "btn ghost") : btn(s.paused ? "Turn it back on" : "Count me in", joinBox, "btn gold"))),
      now.map(card),
      on ? el("div", { class: "card" }, el("h3", {}, now.length ? `The next one is in ${left()}` : `Yours arrives in ${left()}`), el("p", { class: "muted" }, s.people < 10 ? "It works better with more people. Bring a senior who has done something, and a friend who wants to." : "If nobody fits you one week, you won't get anyone. We'd rather say nothing than guess."),
        el("div", { class: "row field" }, btn("Invite people", () => share(false)), btn("Remind me on Fridays", calendar, "btn alt"), btn("Stop getting it", () => sure("Stop the Friday Drop?", "You can come back any time.", "Stop it", () => run(() => K.leaveDrop(), "Stopped.")), "text")))
        : el("div", { class: "card" }, el("h3", {}, "How it works"), el("ol", { class: "plain" }, el("li", {}, "Say what you want to do, and what you've done."), el("li", {}, `${at()}, we give you one person. If nobody has done it yet, you may get someone who wants the same thing.`), el("li", {}, "You have until Sunday night to say yes or pass. Neither of you sees what the other said unless it's yes from both.")), !D().mine.goals && btn("Add what you want to do", goalBox, "btn alt")),
      old.length > 0 && [el("h3", { class: "head" }, "People you've met"), old.map(card)]];
  }
  return { home, screens: { drop } };
};
