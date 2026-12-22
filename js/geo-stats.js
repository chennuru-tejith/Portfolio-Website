// The sums behind the citation tracker, kept apart from the page so they can be tested.
// Follows "There Is No Page One": recall and extra sources (Section 3.6), Jaccard stability, Wilson intervals (Section 3.7).
(function (root) {
  const HOSTS = /\.(vercel\.app|github\.io|netlify\.app|pages\.dev|web\.app|blogspot\.com|wordpress\.com|substack\.com|medium\.com|wixsite\.com)$/;
  // One key per publisher: "https://www.nerdwallet.com/x", "nerdwallet.com" and "NerdWallet" all become "nerdwallet"
  function key(source) {
    let s = String(source || "").trim().toLowerCase();
    if (!s) return "";
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
    const host = s.split(/[/?#\s]/)[0].replace(/:\d+$/, "").replace(/^www\./, "");
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) && !/\s/.test(s.trim())) {
      if (HOSTS.test(host)) return host.replace(HOSTS, "").split(".").pop().replace(/-/g, "");
      const p = host.split(".");
      const at = p.length > 2 && p[p.length - 1].length === 2 && p[p.length - 2].length <= 3 ? p.length - 3 : p.length - 2;
      return p[at].replace(/-/g, "");
    }
    return s.replace(/^the\s+/, "").replace(/[^\p{L}\p{N}]+/gu, "");
  }
  // Lists are typed one per line (commas also work); repeats within a run count once
  function list(text) {
    const seen = new Map();
    for (const raw of String(text || "").split(/[\n,;]+/)) { const label = raw.trim().replace(/^[-*\u2022\d.)\s]+(?=\D)/, "").trim(), k = key(label); if (k && !seen.has(k)) seen.set(k, label); }
    return seen;
  }
  function wilson(hits, n) {
    if (!n) return null;
    const z = 1.959964, p = hits / n, d = 1 + (z * z) / n, mid = (p + (z * z) / (2 * n)) / d, half = (z / d) * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
    return { rate: p, low: Math.max(0, mid - half), high: Math.min(1, mid + half) };
  }
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  function jaccard(a, b) { const all = new Set([...a, ...b]); if (!all.size) return null; return [...a].filter((x) => b.has(x)).length / all.size; }

  // runs: [{ tool, question, shown, named, asked, accuracy }]
  function summary(runs, site) {
    const me = key(site);
    const rows = runs.map((r) => ({ ...r, s: list(r.shown), n: list(r.named) }));
    const cited = (r) => !!me && r.s.has(me);
    const group = (rs) => {
      const cells = new Map();
      for (const r of rs) { const k = r.tool + "\n" + r.question; cells.set(k, [...(cells.get(k) || []), r]); }
      const stable = [];
      for (const c of cells.values()) { const pairs = []; for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) { const v = jaccard(new Set(c[i].s.keys()), new Set(c[j].s.keys())); if (v !== null) pairs.push(v); } if (pairs.length) stable.push(mean(pairs)); }
      const asked = rs.filter((r) => r.asked && r.s.size);
      const hits = rs.filter(cited).length;
      return {
        runs: rs.length, hits, ci: wilson(hits, rs.length), stability: mean(stable), short: [...cells.values()].filter((c) => c.length < 3).length, cells: cells.size,
        recall: mean(asked.map((r) => [...r.s.keys()].filter((k) => r.n.has(k)).length / r.s.size)),
        extra: mean(rs.filter((r) => r.asked).map((r) => [...r.n.keys()].filter((k) => !r.s.has(k)).length)),
      };
    };
    const tools = [...new Set(rows.map((r) => r.tool))].map((t) => ({ tool: t, ...group(rows.filter((r) => r.tool === t)) }));
    const count = new Map();
    for (const r of rows) for (const [k, label] of r.s) { const c = count.get(k) || { key: k, label, runs: 0, me: k === me }; c.runs++; count.set(k, c); }
    const accuracy = {};
    for (const r of rows) if (r.accuracy) accuracy[r.accuracy] = (accuracy[r.accuracy] || 0) + 1;
    // Cited in the answer, but missing from the tool's own account of its sources
    const uncredited = rows.filter((r) => cited(r) && r.asked && !r.n.has(me)).length;
    return { all: group(rows), tools, sources: [...count.values()].sort((a, b) => b.runs - a.runs || a.label.localeCompare(b.label)), accuracy, uncredited };
  }

  // ---------- CSV: a backup that also opens in Excel or Google Sheets ----------
  const COLS = ["date", "tool", "question", "shown", "asked", "named", "accuracy"];
  function toCsv(site, runs) {
    const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    return "\ufeff" + [["site", ...COLS].join(","), ...runs.map((r) => [site, ...COLS.map((c) => (c === "asked" ? (r.asked ? "yes" : "no") : r[c]))].map(cell).join(","))].join("\r\n") + "\r\n";
  }
  function fromCsv(text) {
    const rows = [[""]]; let q = false; const t = String(text).replace(/^\ufeff/, "");
    for (let i = 0; i < t.length; i++) {
      const c = t[i], row = rows[rows.length - 1];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else q = false; } else row[row.length - 1] += c; }
      else if (c === '"') q = true; else if (c === ",") row.push(""); else if (c === "\n") rows.push([""]); else if (c !== "\r") row[row.length - 1] += c;
    }
    const head = rows.shift().map((h) => h.trim().toLowerCase()), at = (n) => head.indexOf(n);
    if (["tool", "question", "shown"].some((n) => at(n) < 0)) throw new Error("That file isn't a backup from this tracker.");
    const get = (r, n) => (at(n) < 0 ? "" : (r[at(n)] || "").replace(/^'(?=[=+\-@\t])/, ""));
    const runs = rows.filter((r) => r.length > 1).slice(0, 5000).map((r) => ({ date: get(r, "date"), tool: get(r, "tool"), question: get(r, "question"), shown: get(r, "shown"), asked: get(r, "asked") === "yes", named: get(r, "named"), accuracy: get(r, "accuracy") }));
    return { site: rows.length ? get(rows[0], "site") : "", runs };
  }
  const api = { key, list, wilson, jaccard, summary, toCsv, fromCsv };
  if (typeof module !== "undefined") module.exports = api; else root.GeoStats = api;
})(typeof window !== "undefined" ? window : globalThis);
