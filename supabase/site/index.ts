// The portfolio's own small service: messages, recommendations and the "Lights out" top ten. It has its own database, apart from Campazz.
// Anyone may send a message or a recommendation, or put a time on the board. Only someone whose GitHub key can change
// the site's repository may read or remove them. The GitHub key is used once to ask GitHub, and is never stored or logged.
import { createClient } from "npm:@supabase/supabase-js@2";

const REPO = "chennuru-tejith/Portfolio-Website", SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET, { auth: { persistSession: false } });
const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
const line = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const text = (v: unknown, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DAY = () => new Date(Date.now() - 864e5).toISOString();
const LATER = "It couldn't be sent just now. Your words are still here, so please try again in a minute.";
type Body = Record<string, unknown>;

async function sign(s: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(s)))].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
// a one-day fingerprint of the visitor's network, used only to limit spam. The address itself is never kept
const network = (req: Request) => sign(`${new Date().toISOString().slice(0, 10)}|${(req.headers.get("x-forwarded-for") || "").split(",")[0].trim()}`);

async function owner(req: Request) {
  const key = req.headers.get("x-github-key") || "";
  if (!/^[\w-]{20,300}$/.test(key)) return false;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}`, { headers: { Authorization: `Bearer ${key}`, Accept: "application/vnd.github+json", "User-Agent": "portfolio-site" } });
    if (!r.ok) return false;
    const j = await r.json();
    return j?.permissions?.push === true && String(j.full_name).toLowerCase() === REPO.toLowerCase();
  } catch { return false; }
}

// ---------- alerts on the owner's own devices. They carry no content, only a knock ----------
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const EC = { name: "ECDSA", namedCurve: "P-256" };
async function pushKey() {
  let { data } = await db.from("push_key").select("pub,priv").maybeSingle();
  if (!data) {
    const k = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]) as CryptoKeyPair;
    await db.from("push_key").insert({ one: true, pub: b64(await crypto.subtle.exportKey("raw", k.publicKey)), priv: await crypto.subtle.exportKey("jwk", k.privateKey) });
    data = (await db.from("push_key").select("pub,priv").maybeSingle()).data;
  }
  return data as { pub: string; priv: JsonWebKey } | null;
}
const CARRIER = /^https:\/\/([\w-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)\//;
async function knock() {
  try {
    const { data } = await db.from("devices").select("endpoint"); if (!data?.length) return 0;
    const k = await pushKey(); if (!k) return 0;
    const priv = await crypto.subtle.importKey("jwk", k.priv, EC, false, ["sign"]), part = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)));
    const sent = await Promise.all(data.map(async ({ endpoint }) => {
      const t = `${part({ typ: "JWT", alg: "ES256" })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: "https://portfolio-website-ten-chi-dtuh5a5jog.vercel.app" })}`;
      const jwt = `${t}.${b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, priv, new TextEncoder().encode(t)))}`;
      const r = await fetch(endpoint, { method: "POST", headers: { Authorization: `vapid t=${jwt}, k=${k.pub}`, TTL: "259200", Urgency: "high", "Content-Length": "0" } });
      if (r.status === 404 || r.status === 410) await db.from("devices").delete().eq("endpoint", endpoint);
      else if (!r.ok) console.error("alert answered", r.status, new URL(endpoint).host);
      return r.ok;
    }));
    return sent.filter(Boolean).length;
  } catch (e) { console.error("alert failed", (e as Error).message); return 0; }
}
// deno-lint-ignore no-explicit-any
const after = (p: Promise<unknown>) => { const e = (globalThis as any).EdgeRuntime; if (e?.waitUntil) e.waitUntil(p); };

// how many a day: `near` from one network, `same` from one reply address, `all` from everyone
async function tooMany(table: string, net: string, email: string, near: number, same: number, all: number) {
  const q = () => db.from(table).select("id", { count: "exact", head: true }).gte("created_at", DAY());
  const [a, b, c] = await Promise.all([q().eq("net", net), q().eq("email", email), q()]);
  if (a.error || b.error || c.error) return out(503, { error: LATER });
  return (a.count ?? 0) >= near || (b.count ?? 0) >= same || (c.count ?? 0) >= all ? out(429, { error: "Too many were sent from here today. Please send an email instead, or try again tomorrow." }) : null;
}

// ---------- messages from the Contact page ----------
async function messages(req: Request, b: Body) {
  if (b.action === "send") {
    if (b.website || Number(b.seconds) < 3) return out(200, { ok: true }); // filled in by a robot
    const kind = ["internship", "project", "hello", "call"].includes(String(b.kind)) ? String(b.kind) : "hello";
    const row = { kind, name: line(b.name, 100), org: line(b.org, 140), email: line(b.email, 200).toLowerCase(), body: text(b.body, 3000), slot: kind === "call" ? line(b.slot, 120) : "", net: await network(req) };
    if (row.name.length < 2) return out(422, { field: "name", error: "Please add your name." });
    if (!MAIL.test(row.email)) return out(422, { field: "email", error: "Please check your email address, so Tejith can reply." });
    if (kind === "call" ? row.slot.length < 4 : row.body.length < 2) return out(422, { field: "body", error: kind === "call" ? "Please pick a day and a time." : "Please write a line or two." });
    const full = await tooMany("messages", row.net, row.email, 8, 5, 300); if (full) return full;
    const { error } = await db.from("messages").insert(row);
    if (error) return out(503, { error: LATER });
    after(knock());
    return out(200, { ok: true });
  }
  if (!["list", "done", "delete", "alert_key", "alert_on", "alert_off", "alert_test"].includes(String(b.action))) return out(400, { error: "Unknown request." });
  if (!(await owner(req))) return out(403, { error: "Only the site's owner can open this." });
  if (b.action === "list") {
    const { data, error } = await db.from("messages").select("id,created_at,kind,name,org,email,body,slot,done").order("created_at", { ascending: false }).limit(200);
    return error ? out(503, { error: "The inbox couldn't be opened just now." }) : out(200, { items: data });
  }
  if (b.action === "alert_key") { const k = await pushKey(); return k ? out(200, { key: k.pub }) : out(503, { error: "Alerts couldn't be set up just now." }); }
  if (b.action === "alert_test") return out(200, { ok: true, sent: await knock() });
  if (b.action === "alert_on" || b.action === "alert_off") {
    const endpoint = String(b.endpoint || "");
    if (endpoint.length > 1000 || !CARRIER.test(endpoint)) return out(400, { error: "This browser can't receive alerts." });
    const { error } = b.action === "alert_on" ? await db.from("devices").upsert({ endpoint }, { onConflict: "endpoint" }) : await db.from("devices").delete().eq("endpoint", endpoint);
    return error ? out(503, { error: "That didn't save. Please try again." }) : out(200, { ok: true });
  }
  const id = String(b.id || ""); if (!UUID.test(id)) return out(400, { error: "Unknown message." });
  const { error } = b.action === "delete" ? await db.from("messages").delete().eq("id", id) : await db.from("messages").update({ done: b.done !== false }).eq("id", id);
  return error ? out(503, { error: "That didn't save. Please try again." }) : out(200, { ok: true });
}

// ---------- recommendations from recommend.html ----------
async function recommendations(req: Request, b: Body) {
  if (b.action === "submit") {
    if (b.website || Number(b.seconds) < 4) return out(200, { ok: true });
    const row = { quote: text(b.quote, 1500), name: line(b.name, 100), role: line(b.role, 120), org: line(b.org, 140), relation: line(b.relation, 200), email: line(b.email, 200).toLowerCase(), link: line(b.link, 300), consent: b.consent === true, net: await network(req) };
    if (row.quote.length < 40) return out(422, { field: "quote", error: "Please write at least a sentence or two." });
    if (row.name.length < 2) return out(422, { field: "name", error: "Please add your name." });
    if (row.role.length < 2) return out(422, { field: "role", error: "Please add your role." });
    if (row.relation.length < 2) return out(422, { field: "relation", error: "Please say how you know Tejith." });
    if (!MAIL.test(row.email)) return out(422, { field: "email", error: "Please check your email address." });
    if (row.link && !/^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/.test(row.link)) return out(422, { field: "link", error: "The link should start with https://" });
    if (!row.consent) return out(422, { field: "consent", error: "Please tick the box so Tejith may publish it." });
    const full = await tooMany("recommendations", row.net, row.email, 5, 3, 300); if (full) return full;
    const { error } = await db.from("recommendations").insert(row);
    if (error) return out(503, { error: LATER });
    after(knock());
    return out(200, { ok: true });
  }
  if (!["list", "published", "delete"].includes(String(b.action))) return out(400, { error: "Unknown request." });
  if (!(await owner(req))) return out(403, { error: "Only the site's owner can open this." });
  if (b.action === "list") {
    const { data, error } = await db.from("recommendations").select("id,created_at,quote,name,role,org,relation,email,link").eq("status", "new").order("created_at", { ascending: false }).limit(100);
    return error ? out(503, { error: "The inbox couldn't be opened just now." }) : out(200, { items: data });
  }
  const id = String(b.id || ""); if (!UUID.test(id)) return out(400, { error: "Unknown recommendation." });
  const { error } = b.action === "delete" ? await db.from("recommendations").delete().eq("id", id) : await db.from("recommendations").update({ status: "published" }).eq("id", id);
  return error ? out(503, { error: "That didn't save. Please try again." }) : out(200, { ok: true });
}

// ---------- the top ten of the "Lights out" game ----------
// names are public, so the plainly offensive ones are turned away. WHOLE holds words that also sit inside real surnames, so only the exact word counts
const BAD = ["fuck", "fuk", "bitch", "cunt", "pussy", "penis", "vagina", "whore", "nigger", "nigga", "faggot", "retard", "porn", "hitler", "asshole", "bastard", "chutiya", "chutya", "madarch", "behench", "bhench", "bhosd", "dengey"];
const WHOLE = ["shit", "dick", "cock", "slut", "rape", "rapist", "nazi", "sexy", "sex", "gandu", "randi", "lund", "lauda", "lavda", "harami", "dengu", "lanja", "modda", "pooku", "puku", "kojja"];
const rude = (n: string) => {
  const plain = n.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/7/g, "t");
  const all = plain.replace(/[^a-z]/g, ""), one = (w: string) => w.replace(/(.)\1+/g, "$1"), words = [all, ...plain.split(/[^a-z]+/)];
  return BAD.some((b) => all.includes(b) || one(all).includes(one(b))) || WHOLE.some((b) => words.some((w) => w === b || one(w) === one(b)));
};
const top = async () => { const { data, error } = await db.from("lights").select("name,ms").order("ms").order("at").limit(10); return error ? null : data; };
async function lights(req: Request, b: Body) {
  if (b.action === "top") { const t = await top(); return t ? out(200, { top: t }) : out(503, { error: "The board couldn't be loaded." }); }
  // each start gets a signed ticket, so a time can only follow a real wait at the lights
  if (b.action === "start") { const s = `${Date.now()}.${crypto.randomUUID()}`; return out(200, { run: `${s}.${await sign(s)}` }); }
  if (b.action === "save") {
    const [at, id, sig] = String(b.run || "").split("."), age = Date.now() - Number(at), ms = Number(b.ms), device = String(b.device || "");
    if (!at || !id || sig !== await sign(`${at}.${id}`)) return out(400, { error: "That run couldn't be checked. Play again and add that one." });
    if (!Number.isInteger(ms) || ms > 1000) return out(422, { error: "Only times under a second go on the board." });
    if (ms < 120) return out(422, { error: "Nobody reacts in under 120 ms, so that counts as a lucky guess." });
    if (age < 4000 + ms) return out(400, { error: "That run couldn't be checked. Play again and add that one." });
    if (age > 15 * 6e4) return out(400, { error: "That run is too old. Play again and add that one." });
    if (!UUID.test(device)) return out(400, { error: "That run couldn't be checked." });
    const name = String(b.name ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
    if ([...name].length < 2 || [...name].length > 16 || !/^[\p{L}\p{M}\p{N} .'\u2019-]+$/u.test(name) || !/\p{L}/u.test(name)) return out(422, { error: "Use 2 to 16 letters for your name." });
    if (rude(name)) return out(422, { error: "Please choose another name." });
    const net = await network(req), old = await db.from("lights").select("id,ms").eq("device", device).maybeSingle(), busy = { error: "It couldn't be saved just now. Please try again." };
    if (old.error) return out(503, busy);
    let best = ms;
    const answer = (code?: string) => code === "23505" ? out(409, { error: "That run is already on the board." }) : out(503, busy);
    if (old.data) {
      best = Math.min(ms, old.data.ms);
      const { error } = await db.from("lights").update(ms < old.data.ms ? { name, ms, run: id, net, at: new Date().toISOString() } : { name }).eq("id", old.data.id);
      if (error) return answer(error.code);
    } else {
      const near = await db.from("lights").select("id", { count: "exact", head: true }).eq("net", net), all = await db.from("lights").select("id", { count: "exact", head: true }).gte("at", DAY());
      if (near.error || all.error) return out(503, busy);
      if ((near.count ?? 0) >= 40 || (all.count ?? 0) >= 1000) return out(429, { error: "The board is full for today. Please try again tomorrow." });
      const { error } = await db.from("lights").insert({ device, name, ms, run: id, net });
      if (error) return answer(error.code);
    }
    const ahead = await db.from("lights").select("id", { count: "exact", head: true }).lt("ms", best);
    return out(200, { ok: true, best, place: (ahead.count ?? 0) + 1, top: await top() || [] });
  }
  if (b.action === "leave") { // anyone may take their own name off again
    const device = String(b.device || ""); if (!UUID.test(device)) return out(400, { error: "Nothing to remove." });
    const { error } = await db.from("lights").delete().eq("device", device);
    return error ? out(503, { error: "That didn't work. Please try again." }) : out(200, { ok: true, top: await top() || [] });
  }
  if (!["list", "delete"].includes(String(b.action))) return out(400, { error: "Unknown request." });
  if (!(await owner(req))) return out(403, { error: "Only the site's owner can open this." });
  if (b.action === "list") {
    const { data, error } = await db.from("lights").select("id,name,ms,at").order("ms").order("at").limit(100);
    return error ? out(503, { error: "The board couldn't be opened just now." }) : out(200, { items: data });
  }
  const id = String(b.id || ""); if (!UUID.test(id)) return out(400, { error: "Unknown entry." });
  const { error } = await db.from("lights").delete().eq("id", id);
  return error ? out(503, { error: "That didn't save. Please try again." }) : out(200, { ok: true });
}

const PARTS: Record<string, (req: Request, b: Body) => Promise<Response>> = { messages, recommendations, lights };
Deno.serve(async (req: Request) => {
  const part = PARTS[new URL(req.url).pathname.split("/").filter(Boolean).pop() || ""];
  if (!part) return out(404, { error: "Nothing here." });
  if (req.method !== "POST") return out(405, { error: "Use the form on the website." });
  const raw = await req.text(); if (raw.length > 12000) return out(413, { error: "That's too long to send." });
  let b: Body; try { b = JSON.parse(raw); } catch { return out(400, { error: "That couldn't be read. Please try again." }); }
  return b && typeof b === "object" ? part(req, b) : out(400, { error: "That couldn't be read. Please try again." });
});
