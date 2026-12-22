// Search and filter for the Index. The table itself is plain HTML, so it can be read without this file.
(function () {
  const $ = (id) => document.getElementById(id), rows = [...$("index").tBodies[0].rows], btns = [...document.querySelectorAll(".seg button")];
  let kind = "";
  const key = (r) => [+r.dataset.l, +r.dataset.s, +r.dataset.o], ahead = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
  function show() {
    const q = $("q").value.trim().toLowerCase(), group = rows.filter((r) => !kind || r.dataset.k === kind); let n = 0;
    rows.forEach((r) => { const on = group.includes(r) && (!q || r.cells[1].textContent.toLowerCase().includes(q)); r.hidden = !on; if (on) { n++; r.cells[0].textContent = 1 + group.filter((x) => ahead(x, r)).length; } });
    const what = kind === "c" ? "companies" : kind === "u" ? "universities" : "organisations";
    $("count").textContent = n ? `${n} ${what}, ranked among ${group.length}` : "Nothing matches. It may be in the list of sites that couldn't be checked, further down.";
  }
  btns.forEach((b) => b.addEventListener("click", () => { kind = b.dataset.k; btns.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); show(); }));
  $("q").addEventListener("input", show);
  $("find").hidden = false; show();
})();
