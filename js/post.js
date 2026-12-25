// Turns what is typed in the blog editor into page markup. Used by the admin page's preview and by build.js, so both always look the same.
// Everything is escaped first, so a post can only ever contain the few things listed here.
(function (root) {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SAFE = /^(https:\/\/[^\s"'<>]+|\/?[\w-]+\.html(#[\w-]*)?|#[\w-]+)$/, PIC = /^assets\/uploads\/[\w.-]+$/;
  const inline = (s) => esc(s)
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, t, u) => { const raw = u.replace(/&amp;/g, "&"); return SAFE.test(raw) ? `<a href="${/^https/.test(raw) ? u : "/" + u.replace(/^\//, "")}"${/^https/.test(raw) ? ' rel="noopener"' : ""}>${t}</a>` : t; })
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<em>$2</em>");
  function render(text, src = (p) => "/" + p) {
    const out = [];
    for (const raw of String(text || "").replace(/\r\n?/g, "\n").replace(/^(#{2,3} .*)\n(?!\n)/gm, "$1\n\n").split(/\n{2,}/)) {
      const b = raw.replace(/^\n+|\s+$/g, ""), l = b.split("\n"); if (!b.trim()) continue;
      const pic = b.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
      if (pic) { if (PIC.test(pic[2])) out.push(`<figure><img src="${esc(src(pic[2]))}" alt="${esc(pic[1])}" loading="lazy">${pic[1] ? `<figcaption>${inline(pic[1])}</figcaption>` : ""}</figure>`); }
      else if (/^### /.test(b)) out.push(`<h3>${inline(b.slice(4))}</h3>`);
      else if (/^## /.test(b)) out.push(`<h2>${inline(b.slice(3))}</h2>`);
      else if (l.every((x) => /^[-*] /.test(x))) out.push(`<ul>${l.map((x) => `<li>${inline(x.slice(2))}</li>`).join("")}</ul>`);
      else if (l.every((x) => /^\d+[.)] /.test(x))) out.push(`<ol>${l.map((x) => `<li>${inline(x.replace(/^\d+[.)] /, ""))}</li>`).join("")}</ol>`);
      else if (l.every((x) => /^>/.test(x))) out.push(`<blockquote><p>${l.map((x) => inline(x.replace(/^> ?/, ""))).join("<br>")}</p></blockquote>`);
      else out.push(`<p>${l.map(inline).join("<br>")}</p>`);
    }
    return out.join("\n");
  }
  const plain = (text) => String(text || "").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^(#{2,3} |> ?|[-*] |\d+[.)] )/gm, "").replace(/\*+/g, "").replace(/\s+/g, " ").trim();
  const words = (text) => (plain(text).match(/\S+/g) || []).length;
  const slug = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70).replace(/-$/, "");
  root.POST = { render, plain, words, slug };
  if (typeof module !== "undefined") module.exports = root.POST;
})(typeof window !== "undefined" ? window : globalThis);
