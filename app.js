// The two links used across the page. Change REPO if the project moves to another account.
const REPO = "https://github.com/fr0stR/clothing-labeler";
const DEMO = "https://clothing-labeling-kmeans-knn.vercel.app";

const D = window.DATA, $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const pct = (x) => (x * 100).toFixed(x < 0.1 ? 1 : 0) + " %";
const ONE = { Dresses: "a dress", "Flip Flops": "flip-flops", Handbags: "a handbag", Heels: "heels", Jeans: "jeans", Sandals: "sandals", Shirts: "a shirt", Shorts: "shorts", Socks: "socks" };
const SWATCH = { Red: "#d32f2f", Orange: "#f57c00", Brown: "#795548", Yellow: "#fbc02d", Green: "#388e3c", Blue: "#1976d2", Purple: "#7b1fa2", Pink: "#ec407a", Black: "#212121", Grey: "#9e9e9e", White: "#fff" };

document.querySelectorAll("[data-repo]").forEach((a) => (a.href = REPO + a.dataset.repo));
document.querySelectorAll("[data-demo]").forEach((a) => (a.href = DEMO));

/* Garment inspector: every result was computed beforehand by the project's Python code */
let g = D.garments[0], k = g.k;

function drawColour() {
  const { pal, px, it } = g.fits[k], ctx = $("quant").getContext("2d"), im = ctx.createImageData(60, 80);
  const rgb = pal.map(([h]) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
  for (let i = 0; i < 4800; i++) im.data.set([...rgb[px[i]], 255], i * 4);
  ctx.putImageData(im, 0, 0);
  const sorted = [...pal].sort((a, b) => b[2] - a[2]);
  const names = [...new Set(sorted.map((p) => p[1]))];
  $("quant").setAttribute("aria-label", `The same photo redrawn with ${k} colours`);
  $("quantcap").textContent = `Redrawn with ${k} colours`;
  $("bar").replaceChildren(...sorted.map(([h, , p]) => { const i = el("i"); i.style.cssText = `background:${h};flex:${p}`; return i; }));
  $("bar").setAttribute("aria-label", "Share of each colour: " + sorted.map((p) => `${p[1]} ${pct(p[2])}`).join(", "));
  $("a-colours").textContent = names.join(", ");
  $("k").value = k; $("kout").textContent = k;
  $("knote").textContent = (k === g.k ? `K = ${k} is what the program chose for this photo.` : `The program chose K = ${g.k} for this photo.`) + ` It settled after ${it} rounds.`;
  $("palette").replaceChildren(...sorted.map(([h, n, p]) => { const i = el("i"); i.style.background = h; return el("li", {}, i, el("span", { textContent: n }), el("span", { textContent: pct(p) })); }));
}

function drawGarment() {
  $("orig").src = `img/g${g.id}.png`; $("orig").alt = `Original photo of ${ONE[g.shape]}`;
  const ok = g.pred === g.shape;
  $("a-shape").textContent = ok ? g.pred : `${g.pred} (wrong)`;
  const card = (src, text, cls = "") => el("li", { className: cls }, el("img", { className: "px", src, alt: "", width: 60, height: 80 }), el("span", { textContent: text }));
  $("neighbours").replaceChildren(card(`img/g${g.id}.png`, "This photo"), ...g.nb.map(([id, l]) => card(`img/n${id}.webp`, l, l === g.shape ? "" : "no")));
  $("verdict").textContent = `${g.votes} of 7 vote for ${g.pred.toLowerCase()}. ` + (ok ? "That is correct." : `It is really ${ONE[g.shape]}, so KNN gets this one wrong.`);
  document.querySelectorAll("#picker button").forEach((b, i) => b.setAttribute("aria-pressed", D.garments[i] === g));
  drawColour();
}

D.garments.forEach((x) => {
  const b = el("button", { type: "button", title: x.name, ariaLabel: x.name }, el("img", { className: "px", src: `img/g${x.id}.png`, alt: "", width: 60, height: 80 }));
  b.onclick = () => { g = x; k = x.k; drawGarment(); };
  $("picker").append(b);
});
$("k").oninput = (e) => { k = +e.target.value; drawColour(); };
drawGarment();

/* Search: same ranking as retrieval_combined / _by_color / _by_shape in the repository */
const q = { colour: D.colors.indexOf("Blue"), shape: D.shapes.indexOf("Jeans") };

function search() {
  const hits = [];
  D.catalog.forEach(([gs, gc, ps, votes, cols], i) => {
    if (q.shape >= 0 && ps !== q.shape) return;
    const share = cols.filter((c) => c[0] === q.colour);
    if (q.colour >= 0 && !share.length) return;
    const s = share.reduce((a, c) => a + c[1], 0), v = votes / 7;
    const score = q.colour >= 0 && q.shape >= 0 ? (s + v) / 2 : q.colour >= 0 ? s : q.shape >= 0 ? v : 0;
    hits.push({ i, score, ok: (q.shape < 0 || gs === q.shape) && (q.colour < 0 || gc.includes(q.colour)) });
  });
  hits.sort((a, b) => b.score - a.score);
  const top = hits.slice(0, 24), right = top.filter((h) => h.ok).length, any = q.colour >= 0 || q.shape >= 0;
  $("count").textContent = !hits.length ? "No photo got both labels. Try another colour or shape."
    : !any ? `All ${hits.length} photos. Pick a colour, a shape or both.`
    : `${hits.length} ${hits.length === 1 ? "photo matches" : "photos match"}. ${right} of the ${top.length} shown ${right === 1 ? "is" : "are"} correct.`;
  $("grid").replaceChildren(...top.map(({ i, ok }) => {
    const [gs, gc] = D.catalog[i], li = el("li", { className: ok ? "" : "no" });
    const label = `${D.shapes[gs]}, ${gc.map((c) => D.colors[c]).join(" and ").toLowerCase()}`;
    li.title = `Real labels: ${label}`; li.setAttribute("role", "img"); li.setAttribute("aria-label", `${label}${ok ? "" : " (wrong result)"}`);
    li.style.backgroundSize = `${D.cols * 100}% ${D.rows * 100}%`;
    li.style.backgroundPosition = `${((i % D.cols) / (D.cols - 1)) * 100}% ${(Math.floor(i / D.cols) / (D.rows - 1)) * 100}%`;
    return li;
  }));
}

function filters(box, names, key, swatch) {
  names.forEach((n, i) => {
    const b = el("button", { type: "button" });
    if (swatch) { const s = el("i"); s.style.background = SWATCH[n]; b.append(s); }
    b.append(n); b.setAttribute("aria-pressed", q[key] === i);
    b.onclick = () => { q[key] = q[key] === i ? -1 : i; [...$(box).children].forEach((c, j) => c.setAttribute("aria-pressed", q[key] === j)); search(); };
    $(box).append(b);
  });
}
filters("f-colour", D.colors, "colour", true); filters("f-shape", D.shapes, "shape"); search();

/* Confusion matrix */
const head = el("tr", {}, el("td"), ...D.shapes.map((s) => el("th", { scope: "col", textContent: s })));
$("cm").append(el("thead", {}, head), el("tbody", {}, ...D.confusion.map((row, r) => el("tr", {}, el("th", { scope: "row", textContent: D.shapes[r] }), ...row.map((n) => {
  const t = Math.sqrt(n / 99), td = el("td", { textContent: n || "" });
  td.style.background = n ? `rgba(var(--cm),${0.1 + 0.85 * t})` : "var(--wash)"; if (t > 0.6) td.style.color = "#fff";
  return td;
})))));
