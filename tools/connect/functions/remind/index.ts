// Sends the daily reminders and the phone alerts. The database calls it every 5 minutes, only when something is waiting, with a secret only the two of them know.
// A reminder carries nothing. An alert carries one encrypted word, such as "drop". The sentences live in campus/sw.js on the student's own device. Keys are made here on the first run and kept in the database.
const env = (k) => Deno.env.get(k) || "", b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), text = (o) => b64(new TextEncoder().encode(JSON.stringify(o)));
const EC = { name: "ECDSA", namedCurve: "P-256" };

const raw = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)), join = (...l) => { const o = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o; }, bytes = (t) => new TextEncoder().encode(t);
const mac = async (key, data) => new Uint8Array(await crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), data));
// RFC 8291: only the browser that made these two keys can read it, not the company that carries it
async function seal(word, p256dh, auth) {
  const theirs = raw(p256dh), secret = raw(auth), DH = { name: "ECDH", namedCurve: "P-256" }, my = await crypto.subtle.generateKey(DH, true, ["deriveBits"]), pub = new Uint8Array(await crypto.subtle.exportKey("raw", my.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, DH, false, []) }, my.privateKey, 256)), one = new Uint8Array([1]), salt = crypto.getRandomValues(new Uint8Array(16));
  const base = await mac(salt, await mac(await mac(secret, shared), join(bytes("WebPush: info\0"), theirs, pub, one))), key = (await mac(base, join(bytes("Content-Encoding: aes128gcm\0"), one))).slice(0, 16), iv = (await mac(base, join(bytes("Content-Encoding: nonce\0"), one))).slice(0, 12);
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]), join(bytes(word), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, box);
}

Deno.serve(async (q) => {
  const say = (status, o = {}) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } }), secret = q.headers.get("x-remind") || "", boss = env("SUPABASE_SERVICE_ROLE_KEY");
  if (q.method !== "POST" || !/^[0-9a-f]{64}$/.test(secret)) return say(403);
  const rpc = async (name, body = {}) => { const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: boss, Authorization: "Bearer " + boss, "Content-Type": "application/json" }, body: JSON.stringify({ secret, ...body }) }), t = await r.text(); if (!r.ok) throw new Error(`${name} ${r.status}`); return t ? JSON.parse(t) : null; };
  let key; try { key = await rpc("remind_key"); } catch { return say(403); }
  try {
    if (!key.pub) { const k = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]); await rpc("remind_save_key", { pub: b64(await crypto.subtle.exportKey("raw", k.publicKey)), priv: await crypto.subtle.exportKey("jwk", k.privateKey) }); key = await rpc("remind_key"); }
    const sign = await crypto.subtle.importKey("jwk", key.priv, EC, false, ["sign"]), passes = new Map(), pass = async (aud) => {
      if (!passes.has(aud)) { const t = `${text({ typ: "JWT", alg: "ES256" })}.${text({ aud, exp: Math.floor(Date.now() / 1000) + 43200, sub: "https://campazz.vercel.app" })}`; passes.set(aud, `${t}.${b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, sign, new TextEncoder().encode(t)))}`); }
      return passes.get(aud);
    };
    const l = [...(await rpc("remind_due")), ...(await rpc("remind_outbox"))]; let sent = 0;
    const one = async ({ endpoint, p256dh, auth, kind }) => {
      try { const body = kind ? await seal(kind, p256dh, auth) : null, r = await fetch(endpoint, { method: "POST", headers: { Authorization: `vapid t=${await pass(new URL(endpoint).origin)}, k=${key.pub}`, TTL: "7200", Urgency: kind === "complaint" ? "high" : "normal", ...(body ? { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Topic: kind } : { "Content-Length": "0" }) }, ...(body ? { body } : {}) });
        if (r.ok) sent++; else if (r.status === 404 || r.status === 410) await rpc("remind_gone", { endpoint }); else console.error("push answered", r.status, new URL(endpoint).host); } catch (e) { console.error("push failed", e.message); }
    };
    for (let i = 0; i < l.length; i += 20) await Promise.all(l.slice(i, i + 20).map(one));
    return say(200, { due: l.length, sent });
  } catch (e) { console.error(e.message); return say(500); }
});
