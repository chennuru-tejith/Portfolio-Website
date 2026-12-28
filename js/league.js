// "Find your college". The table is plain HTML, so it can be read without this file.
(function () {
  const $ = (id) => document.getElementById(id), rows = [...$("league").tBodies[0].rows], all = rows.length;
  const plain = (s) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, "").replace(/\s+/g, " ").trim(), text = rows.map((r) => plain(r.cells[1].innerText.replace(/\n/g, " ")));
  let open = false; // a link to one college opens the whole table
  function show() {
    const words = plain($("q").value).split(" ").filter(Boolean); let n = 0;
    rows.forEach((r, i) => { const hit = words.every((w) => text[i].includes(w)), on = hit && (open || words.length || i < 20); r.hidden = !on; if (on) n++; });
    $("more").hidden = open || !!words.length;
    $("count").textContent = !words.length ? (open ? `All ${all} colleges` : `The first 20 of ${all} colleges`) : n ? `${n} of ${all} colleges` : "No college here matches that. If you spelled it as the college does, none of the 120 answers named it.";
  }
  $("q").addEventListener("input", show);
  $("more").firstElementChild.addEventListener("click", () => { open = true; show(); const h = rows[20].cells[1]; h.tabIndex = -1; h.focus({ preventScroll: true }); });
  const jump = () => { const r = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (r && rows.includes(r)) { open = true; $("q").value = ""; show(); r.scrollIntoView({ block: "center" }); } };
  addEventListener("hashchange", jump);
  $("find").hidden = false; show(); jump();
})();
