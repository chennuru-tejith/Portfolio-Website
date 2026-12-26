/* Two University Days, a year apart. The folder lifts out of the photo and opens on the real certificates. */
(() => {
  const root = document.getElementById("twoyears"); if (!root) return;
  const A = "assets/awards/", $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const SETS = {
    2025: [["c25-second", "2nd in my batch"], ["c25-leader", "Best Leader"], ["c25-allround", "Best All-Rounder"]],
    2026: [["c26-third", "3rd in my batch"], ["c26-peer", "Peer support and voluntary work"]],
  };
  // the held folder's corners in each photo, in % of the photo: top left, top right, bottom right, bottom left
  const HELD = {
    2025: [[28.6, 43.7], [68.6, 39.8], [72.6, 55.2], [33.1, 59.6]],
    2026: [[18.9, 39.4], [56.4, 37.2], [59.1, 50.9], [21.7, 53]],
  };
  const EASE = "cubic-bezier(.2,.75,.2,1)";
  let dlg, fd, tilt, left, right, paper, year, at = 0, busy = false, from;

  function build() {
    dlg = document.createElement("dialog"); dlg.className = "fold"; dlg.setAttribute("aria-label", "Certificates");
    dlg.innerHTML = `<div class="fold-bg"></div><button type="button" class="fold-x" aria-label="Close the folder">Close</button>
      <div class="fd-stage"><div class="fd"><div class="fd-tilt"><div class="fd-l"><img class="fd-lp" alt="" draggable="false" /></div><div class="fd-r"><img class="fd-c" alt="" draggable="false" /></div></div></div></div>
      <div class="fold-foot"><p></p><div class="fold-pick" role="group" aria-label="Certificates in this folder"></div></div>`;
    document.body.append(dlg);
    fd = $(".fd", dlg); tilt = $(".fd-tilt", dlg); left = $(".fd-l", dlg); right = $(".fd-r", dlg); paper = $(".fd-c", dlg);
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); shut(); });
    dlg.addEventListener("click", (e) => {
      const b = e.target.closest("[data-c]"); if (b) return turn(+b.dataset.c);
      if (e.target.closest(".fold-x") || !e.target.closest(".fd, .fold-foot")) shut();
    });
    dlg.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); turn((at + d + SETS[year].length) % SETS[year].length); } });
    dlg.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") lean((e.clientX / innerWidth - .5) * 9, (.5 - e.clientY / innerHeight) * 7); });
  }

  // the open folder leans a little towards the cursor
  let lx = 0, ly = 0, tx = 0, ty = 0, raf = 0;
  function lean(x, y) { tx = x; ty = y; if (!raf) raf = requestAnimationFrame(step); }
  function step() {
    lx += (tx - lx) * .12; ly += (ty - ly) * .12;
    tilt.style.transform = `rotateX(${ly.toFixed(2)}deg) rotateY(${lx.toFixed(2)}deg)`;
    raf = Math.abs(tx - lx) + Math.abs(ty - ly) > .02 ? requestAnimationFrame(step) : 0;
  }

  const one = () => matchMedia("(max-width: 760px)").matches;
  const load = (img, src) => { img.src = src; return img.decode().catch(() => {}); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // where the folder sits in his hands, as a transform of the open folder
  function held() {
    const r = $(".ty-in", from).getBoundingClientRect(), f = $(".fd-stage", dlg).getBoundingClientRect();
    const p = HELD[year].map(([x, y]) => [r.left + r.width * x / 100, r.top + r.height * y / 100]);
    const cx = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, cy = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
    const a = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]), w = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]);
    return { x: cx - f.left - f.width / 2, y: cy - f.top - f.height / 2, a: a * 57.3, s: w / fd.offsetWidth };
  }
  // on a phone only the certificate side fits, so the other half folds behind it
  const rest = () => one() ? `translate(${(-fd.offsetWidth * .2615).toFixed(1)}px,0) rotate(0deg) scale(1)` : "translate(0,0) rotate(0deg) scale(1)";
  const endL = () => one() ? "rotateY(-179deg)" : "rotateY(0deg)";

  function fly(out) {
    const h = held(), n = one(), d = out ? 560 : 950, o = { duration: d, easing: EASE, fill: "forwards", direction: out ? "reverse" : "normal" };
    if (out) o.easing = "cubic-bezier(.7,0,.6,1)";
    const k = `translate(${h.x}px,${h.y}px) rotate(${h.a}deg) scale(${h.s})`;
    fd.animate([{ transform: k, opacity: 0 }, { opacity: 1, offset: .1 }, { transform: `translate(${h.x * .45}px,${h.y * .45 - 34}px) rotate(${h.a * .5}deg) scale(${h.s + (1 - h.s) * .5})`, offset: .45 }, { transform: rest(), opacity: 1 }], o);
    left.animate([{ transform: "rotateY(14deg)" }, { transform: n ? "rotateY(-60deg)" : "rotateY(58deg)", offset: .5 }, { transform: endL() }], o);
    right.animate([{ transform: "rotateY(-14deg)" }, { transform: n ? "rotateY(-14deg)" : "rotateY(-50deg)", offset: .5 }, { transform: "rotateY(0deg)" }], o);
    $(".fold-bg", dlg).animate([{ opacity: 0 }, { opacity: 1 }], { duration: d * .8, fill: "both", direction: o.direction });
    [$(".fold-foot", dlg), $(".fold-x", dlg)].forEach((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: out ? 0 : d * .7, fill: "both", direction: o.direction }));
    return wait(d);
  }

  function mark() {
    $$("[data-c]", dlg).forEach((b, i) => b.setAttribute("aria-pressed", i === at));
    paper.alt = `Certificate: ${SETS[year][at][1]}, University Day, 30 September ${year}`;
  }

  async function open(y, i, fig) {
    if (busy) return; busy = true;
    if (!dlg) build();
    year = y; at = i; from = fig; tx = ty = lx = ly = 0; tilt.style.transform = "";
    $(".fold-foot p", dlg).textContent = `University Day, 30 September ${y}`;
    $(".fold-pick", dlg).innerHTML = SETS[y].map((c, n) => `<button type="button" data-c="${n}">${c[1]}</button>`).join("");
    mark();
    const base = new Image();
    await Promise.race([Promise.all([load(base, A + "folder.webp"), load(paper, `${A}${SETS[y][i][0]}.webp`), y === 2025 ? load($(".fd-lp", dlg), A + "left25.webp") : 0]), wait(2500)]);
    $(".fd-lp", dlg).hidden = y !== 2025;
    dlg.showModal(); document.documentElement.classList.add("folding");
    // draw everything at full size once, unseen, so no part of it arrives late
    fd.style.opacity = .01; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))); fd.style.opacity = "";
    await fly(false); busy = false;
    SETS[y].forEach((c) => { new Image().src = `${A}${c[0]}.webp`; });
  }

  async function shut() {
    if (busy || !dlg.open) return; busy = true; lean(0, 0);
    await fly(true);
    dlg.close(); document.documentElement.classList.remove("folding"); busy = false;
  }

  // the certificate slides out of the frame and the next one drops in
  async function turn(i) {
    if (busy || i === at) return; busy = true;
    const next = paper.cloneNode(); at = i;
    await load(next, `${A}${SETS[year][i][0]}.webp`);
    const old = paper; old.after(next); old.style.zIndex = 2; paper = next; mark();
    next.animate([{ transform: "translateY(5%)", opacity: .2 }, { transform: "none", opacity: 1 }], { duration: 420, easing: EASE });
    old.animate([{ transform: "none", opacity: 1 }, { transform: "translate(4%,-46%) rotate(4deg)", opacity: 1, offset: .7 }, { transform: "translate(7%,-74%) rotate(7deg)", opacity: 0 }], { duration: 520, easing: "cubic-bezier(.5,0,.7,.6)", fill: "forwards" });
    await wait(520); old.remove(); busy = false;
  }

  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fold]"); if (!b) return;
    const y = +b.dataset.year; open(y, +b.dataset.fold, $(`.ty[data-year="${y}"]`, root));
  });

  // the two photos drift against each other as the cursor crosses them
  const stage = $(".ty-stage", root), ins = $$(".ty-in", root);
  let mx = 0, cx = 0, r2 = 0;
  const drift = () => { cx += (mx - cx) * .1; ins.forEach((el, i) => { el.style.transform = `translate3d(${(cx * (i ? 1 : -1) * 9).toFixed(2)}px,0,0) scale(1.035)`; }); r2 = Math.abs(mx - cx) > .004 ? requestAnimationFrame(drift) : 0; };
  stage.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; const r = stage.getBoundingClientRect(); mx = ((e.clientX - r.left) / r.width - .5) * 2; if (!r2) r2 = requestAnimationFrame(drift); });
  stage.addEventListener("pointerleave", () => { mx = 0; if (!r2) r2 = requestAnimationFrame(drift); });
})();
