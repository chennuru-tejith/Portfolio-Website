// The recommendation form. Keeps a draft in this browser, shows how the words will look, and sends them to Tejith's inbox.
(function () {
  const $ = (id) => document.getElementById(id);
  const KEY = "tejith-rec-draft", FIELDS = ["quote", "name", "role", "org", "relation", "email", "link"], started = Date.now();
  const form = $("recForm"), msg = $("msg"), send = $("send");
  const val = (k) => $(k).value.trim();

  function show() {
    $("pQuote").textContent = val("quote") || "Your words will appear here as you type.";
    $("pName").textContent = val("name") || "Your name";
    $("pRole").textContent = [val("role"), val("org")].filter(Boolean).join(", ");
    $("pRel").textContent = val("relation");
    const n = $("quote").value.length; $("count").textContent = n > 1200 ? `${1500 - n} characters left` : "";
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(FIELDS.map((k) => [k, $(k).value])))); } catch {} };
  try { const d = JSON.parse(localStorage.getItem(KEY) || "{}"); FIELDS.forEach((k) => { if (typeof d[k] === "string") $(k).value = d[k]; }); } catch {}

  function fault(k, why) {
    $(k).toggleAttribute("aria-invalid", !!why); if (why) $(k).setAttribute("aria-invalid", "true");
    $(k + "Err").textContent = why || "";
  }
  const checks = [
    ["quote", () => val("quote").length >= 40 || "Please write at least a sentence or two."],
    ["name", () => val("name").length >= 2 || "Please add your name."],
    ["role", () => val("role").length >= 2 || "Please add your role."],
    ["relation", () => val("relation").length >= 2 || "Please say how you know Tejith."],
    ["email", () => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val("email")) || "Please check your email address."],
    ["link", () => !val("link") || /^https:\/\/[^\s]+\.[^\s]+$/.test(val("link")) || "The link should start with https://"],
    ["consent", () => $("consent").checked || "Please tick the box so Tejith may publish it."],
  ];
  form.addEventListener("input", (e) => { const k = e.target.id; if ($(k + "Err")) fault(k, ""); show(); save(); });
  $("link").addEventListener("change", () => { const v = val("link"); if (v && !/^https?:/i.test(v) && /\./.test(v)) $("link").value = "https://" + v; else $("link").value = v.replace(/^http:/i, "https:"); save(); });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    let first = null;
    for (const [k, ok] of checks) { const r = ok(); fault(k, r === true ? "" : r); if (r !== true && !first) first = k; }
    if (first) { msg.textContent = ""; return $(first).focus(); }
    send.disabled = true; msg.textContent = "Sending…";
    // The inbox treats an instant send as a robot, so someone returning to a saved draft waits a moment instead of being dropped.
    const early = 5000 - (Date.now() - started); if (early > 0) await new Promise((r) => setTimeout(r, early));
    const body = { action: "submit", consent: true, website: $("website").value, seconds: Math.round((Date.now() - started) / 1000) };
    FIELDS.forEach((k) => (body[k] = val(k)));
    try {
      const r = await fetch("api/recommendations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) {
        try { localStorage.removeItem(KEY); } catch {}
        form.hidden = true; $("done").hidden = false; $("done").focus(); scrollTo(0, 0); return;
      }
      msg.textContent = j.error || "It couldn't be sent just now. Your words are still here, so please try again in a minute.";
      if (j.field && $(j.field)) { fault(j.field, j.error); msg.textContent = ""; $(j.field).focus(); }
    } catch { msg.textContent = "It couldn't be sent. Check your connection and try again. Your words are still here."; }
    send.disabled = false;
  });
  show();
})();
