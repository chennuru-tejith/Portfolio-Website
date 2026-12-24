// Emails one person at a company: did this student really work there? Runs on Supabase, never in the browser,
// because whoever holds the link can answer it. The address is used once here and is not stored.
// Secrets it needs: RESEND_API_KEY, and MAIL_FROM such as "Campazz <confirm@campazz.com>".
const SITE = "https://campazz.vercel.app", OK = [SITE, "https://campazz.com", "https://www.campazz.com"];
const env = (k) => Deno.env.get(k) || "", hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""), scramble = async (t) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
const month = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

async function rpc(name, body, key, token) {
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: key, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(body) }), t = await r.text(), d = t ? JSON.parse(t) : null;
  if (!r.ok) { const e = new Error(d && d.code === "P0001" ? d.message : "That didn't work. Try again."); e.plain = true; throw e; } return d;
}

Deno.serve(async (q) => {
  const from = q.headers.get("origin") || "", H = { "Access-Control-Allow-Origin": OK.includes(from) ? from : SITE, "Access-Control-Allow-Headers": "authorization, apikey, content-type, prefer", "Access-Control-Allow-Methods": "POST", Vary: "Origin", "Content-Type": "application/json" };
  const say = (status, message) => new Response(JSON.stringify(message ? { code: "P0001", message } : {}), { status, headers: H });
  if (q.method === "OPTIONS") return new Response(null, { status: 204, headers: H });
  if (q.method !== "POST") return say(405, "Not allowed");
  if (!env("RESEND_API_KEY") || !env("MAIL_FROM")) return say(503, "Company checks aren't switched on yet.");
  const anon = env("SUPABASE_ANON_KEY"), boss = env("SUPABASE_SERVICE_ROLE_KEY"), token = (q.headers.get("authorization") || "").replace(/^Bearer /, "");
  try {
    const u = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, { headers: { apikey: anon, Authorization: "Bearer " + token } }); if (!u.ok) return say(401, "Sign in again.");
    const me = (await u.json()).id, b = await q.json(), mail = String(b.email || "").trim().toLowerCase(), exp = Number(b.experience);
    if (!/^[a-z0-9._%'-]{1,64}(\+[a-z0-9._-]{1,30})?@[a-z0-9.-]{3,120}$/.test(mail) || !Number.isSafeInteger(exp)) return say(400, "Type their full work email address.");
    const domain = mail.split("@")[1], [x] = await rpc("company_ready", { exp, domain }, anon, token);          // asked as the student, so every rule about them applies
    const link = hex(crypto.getRandomValues(new Uint8Array(32))), scrambled = await scramble(link);
    await rpc("begin_company_check", { who: me, exp, domain, mail: await scramble(mail.replace(/\+.*@/, "@")), token: scrambled }, boss, boss);
    const one = (t) => String(t).replace(/\s+/g, " ").trim(), when = x.ended ? `${month(x.started)} to ${month(x.ended)}` : `${month(x.started)} until now`;
    const text = `Hello,\n\n${one(x.name)} says they worked with you, and asked us to check it with you.\n\nRole: ${one(x.role)}\nCompany: ${one(x.org)}\nWhen: ${when}\n\nIs that right? Answer here. You don't need an account:\n${SITE}/confirm.html#${link}\n\nIf you say yes, their profile will say it was confirmed from an address at ${domain}. Your name and email address are never shown.\n\nThe link works once, for 14 days. If you don't know this person, you can say no or ignore this email.\n\nCampazz, where university students show what they have really done\n${SITE}`;
    const sent = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + env("RESEND_API_KEY"), "Content-Type": "application/json" }, body: JSON.stringify({ from: env("MAIL_FROM"), to: [mail], subject: `Did ${one(x.name)} work with you?`, text }) }).catch(() => ({ ok: false, status: 0 }));
    if (!sent.ok) { console.error("Resend answered", sent.status); await rpc("cancel_company_check", { token: scrambled }, boss, boss); return say(502, "The email didn't go out. Try again later."); }
    return say(200);
  } catch (e) { if (!e.plain) console.error(String(e)); return say(400, e.plain ? e.message : "That didn't work. Try again."); }
});
