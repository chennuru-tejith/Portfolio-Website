// Search and filter for the Index. The table itself is plain HTML, so it can be read without this file.
(function () {
  const $ = (id) => document.getElementById(id), rows = [...$("index").tBodies[0].rows], btns = [...document.querySelectorAll(".seg button")];
  let kind = "", open = false; // the first 20 show until someone asks for the rest; a link to one row opens the whole table
  const key = (r) => [+r.dataset.l, +r.dataset.s, +r.dataset.o], ahead = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  function show() {
    const q = $("q").value.trim().toLowerCase(), group = rows.filter((r) => !kind || r.dataset.k === kind); let n = 0;
    rows.forEach((r) => { const hit = group.includes(r) && (!q || r.cells[1].textContent.toLowerCase().includes(q)), on = hit && (open || q || n < 20); r.hidden = !on; if (on) { n++; r.cells[0].textContent = 1 + group.filter((x) => ahead(x, r)).length; } });
    const what = kind === "c" ? "companies" : kind === "u" ? "universities" : "organisations";
    const cut = !open && !q && group.length > 20; $("more").hidden = !cut; $("more").firstElementChild.textContent = `Show all ${group.length}`;
    $("count").textContent = cut ? `The first 20 of ${group.length} ${what}` : n ? `${n} ${what}, ranked among ${group.length}` : "Nothing matches. It may be in the list of sites that couldn't be checked, further down.";
  }
  btns.forEach((b) => b.addEventListener("click", () => { kind = b.dataset.k; btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); show(); }));
  $("q").addEventListener("input", show);
  $("more").firstElementChild.addEventListener("click", () => { const first = rows.find((r) => r.hidden && (!kind || r.dataset.k === kind)); open = true; show(); if (first) { first.cells[1].tabIndex = -1; first.cells[1].focus({ preventScroll: true }); } });
  const jump = () => { const r = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (r && rows.includes(r)) { open = true; kind = ""; btns.forEach((x) => x.setAttribute("aria-pressed", String(!x.dataset.k))); $("q").value = ""; show(); r.scrollIntoView({ block: "center" }); } };
  addEventListener("hashchange", jump);
  $("find").hidden = false; show(); jump();
})();
