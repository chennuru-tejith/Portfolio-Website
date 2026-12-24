// Sends the daily reminders. The database calls it every 15 minutes, only when somebody is due, with a secret only the two of them know.
// The push carries no words: the text lives in campus/sw.js on the student's own device. Keys are made here on the first run and kept in the database.
const env = (k) => Deno.env.get(k) || "", b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), text = (o) => b64(new TextEncoder().encode(JSON.stringify(o)));
const EC = { name: "ECDSA", namedCurve: "P-256" };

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
    const l = await rpc("remind_due"); let sent = 0;
    const one = async ({ endpoint }) => {
      try { const r = await fetch(endpoint, { method: "POST", headers: { Authorization: `vapid t=${await pass(new URL(endpoint).origin)}, k=${key.pub}`, TTL: "7200", Urgency: "normal", "Content-Length": "0" } });
        if (r.ok) sent++; else if (r.status === 404 || r.status === 410) await rpc("remind_gone", { endpoint }); else console.error("push answered", r.status, new URL(endpoint).host); } catch (e) { console.error("push failed", e.message); }
    };
    for (let i = 0; i < l.length; i += 20) await Promise.all(l.slice(i, i + 20).map(one));
    return say(200, { due: l.length, sent });
  } catch (e) { console.error(e.message); return say(500); }
});
