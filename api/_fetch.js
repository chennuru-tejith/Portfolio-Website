// Fetches a public web page safely. Visitors choose the address, so every hop is checked:
// only http(s) on the normal ports, never a private or internal network, with size and time limits.
const http = require("http");
const https = require("https");
const dns = require("dns");
const net = require("net");
const zlib = require("zlib");

const UA = "Mozilla/5.0 (compatible; GEOCheck/1.0; +https://portfolio-website-ten-chi-dtuh5a5jog.vercel.app/geo-check.html)";

const blocked4 = new net.BlockList();
for (const [ip, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]]) blocked4.addSubnet(ip, bits, "ipv4");
const public6 = new net.BlockList();
public6.addSubnet("2000::", 3, "ipv6");
const blocked6 = new net.BlockList();
for (const [ip, bits] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]]) blocked6.addSubnet(ip, bits, "ipv6");

const isPublicIp = (ip) => {
  const v = net.isIP(ip);
  if (v === 4) return !blocked4.check(ip, "ipv4");
  if (v === 6) return public6.check(ip, "ipv6") && !blocked6.check(ip, "ipv6");
  return false;
};

class CheckError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

// The address is resolved and checked in the same step the connection uses,
// so a name cannot pass the check and then point somewhere else.
const safeLookup = (host, options, cb) => {
  dns.lookup(host, { ...options, all: true }, (err, list) => {
    if (err) return cb(err);
    if (!list.length || !list.every((a) => isPublicIp(a.address))) return cb(new CheckError("private", "That address isn't on the public internet."));
    if (options.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
};

function assertAllowed(u, allowPrivate) {
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new CheckError("bad_url", "Only http and https addresses can be checked.");
  if (u.username || u.password) throw new CheckError("bad_url", "Please leave usernames and passwords out of the address.");
  if (allowPrivate) return;
  if (u.port) throw new CheckError("bad_url", "Only websites on the standard ports can be checked.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && !isPublicIp(host)) throw new CheckError("private", "That address isn't on the public internet.");
}

function requestOnce(u, { signal, maxBytes, allowPrivate, accept }) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const req = (u.protocol === "https:" ? https : http).get(u, {
      signal,
      agent: false,
      lookup: allowPrivate ? undefined : safeLookup,
      headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "en;q=0.9,*;q=0.5", "Accept-Encoding": "gzip, br, deflate" },
    }, (res) => {
      const ms = Date.now() - started;
      const done = (body, truncated) => resolve({ status: res.statusCode, headers: res.headers, body, truncated, ms });
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.destroy(); return done(Buffer.alloc(0), false); }
      const enc = String(res.headers["content-encoding"] || "").toLowerCase();
      const unzip = enc.includes("br") ? zlib.createBrotliDecompress() : /gzip|deflate/.test(enc) ? zlib.createUnzip() : null;
      const out = unzip ? res.pipe(unzip) : res;
      const chunks = []; let size = 0, finished = false;
      const finish = (truncated) => { if (finished) return; finished = true; done(Buffer.concat(chunks), truncated); };
      out.on("data", (c) => {
        if (finished) return;
        const room = maxBytes - size;
        chunks.push(c.length > room ? c.subarray(0, room) : c);
        size += c.length;
        if (size >= maxBytes) { finish(true); res.destroy(); if (unzip) unzip.destroy(); }
      });
      out.on("end", () => finish(false));
      const fail = (e) => { if (!finished) { finished = true; reject(e); } };
      out.on("error", fail); res.on("error", fail);
      res.on("aborted", () => fail(new Error("aborted")));
    });
    req.on("error", reject);
  });
}

async function safeFetch(address, { timeout = 8000, maxBytes = 1500000, allowPrivate = false, accept = "text/html,application/xhtml+xml,*/*;q=0.5" } = {}) {
  const signal = AbortSignal.timeout(timeout);
  let u = new URL(address);
  for (let hop = 0; hop <= 5; hop++) {
    assertAllowed(u, allowPrivate);
    let r;
    try { r = await requestOnce(u, { signal, maxBytes, allowPrivate, accept }); }
    catch (e) { if (signal.aborted) throw new CheckError("timeout", "The website took too long to answer."); throw e; }
    if (r.status >= 300 && r.status < 400 && r.headers.location) {
      try { u = new URL(r.headers.location, u); } catch { throw new CheckError("redirect", "The website redirects to an address that doesn't work."); }
      continue;
    }
    const charset = (/charset=["']?([\w-]+)/i.exec(r.headers["content-type"] || "") || /<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(r.body.subarray(0, 2048).toString("latin1")) || [])[1];
    let text;
    try { text = new TextDecoder(charset || "utf-8").decode(r.body); } catch { text = r.body.toString("utf8"); }
    return { ...r, body: undefined, bytes: r.body.length, text, url: u.href };
  }
  throw new CheckError("redirect", "The website redirects too many times.");
}

module.exports = { safeFetch, isPublicIp, CheckError };
