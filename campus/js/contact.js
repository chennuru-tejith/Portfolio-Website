// Campazz: the complaint form on the contact page. It works without an account.
(function () {
  const K = window.CAMPAZZ, f = document.getElementById("complain"), s = document.getElementById("status"), at = (t) => new Date(t).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true });
  const soon = (t) => (new Date(t) - Date.now() < 108e5 ? "This goes ahead of everything else." : `You'll have an answer by ${at(t)}.`);
  const note = (form, text, bad) => { const p = form.querySelector(".note"); p.textContent = text; p.className = "note " + (bad ? "err" : "field"); };
  const start = K.back().catch(() => false); // if they're signed in, the complaint says so
  const send = (form, work) => form.addEventListener("submit", async (e) => { e.preventDefault(); const b = form.querySelector("button"); if (!form.reportValidity()) return; b.disabled = true; note(form, "Sending"); try { await start; await work(new FormData(form)); } catch (x) { note(form, x.message, true); } finally { b.disabled = false; } });
  send(f, async (d) => {
    const r = await K.complain(Object.fromEntries(["kind", "name", "email", "place", "words", "trap"].map((k) => [k, String(d.get(k) || "").trim()]))), h = document.createElement("h2"), p = document.createElement("p"), q = document.createElement("p");
    h.textContent = "We have it"; h.tabIndex = -1; p.append("Your number is ", Object.assign(document.createElement("b"), { textContent: r.ticket }), ". Write it down, or take a screenshot."); q.textContent = `${soon(r.due)} You can look it up below with this number and your email address.`; f.replaceChildren(h, p, q); h.focus();
  });
  send(s, async (d) => { const r = await K.complaintState(String(d.get("ticket")).trim(), String(d.get("email")).trim()); note(s, !r ? "We can't find that. Check the number and the email address you used." : r.decided ? `Answered on ${at(r.decided)}: ${r.decision}` : `We have it. ${soon(r.due)}`, !r); });
})();
