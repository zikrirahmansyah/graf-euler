// Tampilan dan animasi graf. Semua perhitungan Euler dilakukan Python lewat fetch("/api/analisis").
// Alur: ubah graf (N, E) -> hitung() kirim ke Python -> terima rute -> animasi di draw().

const N0 = {
  A: [24, 24],
  B: [161, 24],
  C: [160, 91],
  D: [88, 160],
  E: [24, 160],
  F: [336, 98],
  G: [506, 59],
  H: [506, 301],
  I: [336, 301],
  J: [222, 301],
  K: [87, 295],
  L: [24, 82],
};
const E0 = [
  ["A", "B", 66],
  ["B", "C", 19],
  ["A", "L", 19],
  ["L", "E", 51],
  ["L", "C", 66],
  ["E", "D", 22],
  ["D", "K", 78],
  ["K", "J", 36],
  ["J", "I", 24],
  ["I", "H", 184],
  ["H", "G", 116],
  ["G", "F", 93],
  ["I", "F", 130],
  ["B", "F", 88],
  ["C", "J", 185],
  ["C", "D", 85],
];
let N = JSON.parse(JSON.stringify(N0)),
  E = JSON.parse(JSON.stringify(E0));
const $ = (id) => document.getElementById(id),
  ns = "http://www.w3.org/2000/svg";
let route = [],
  i = 0,
  timer = null,
  cnt = {},
  addMode = false,
  drag = null;
const key = (a, b) => [a, b].sort().join("-");
const msg = (t) => {
  $("msg").textContent = t;
};
function el(t, a) {
  const e = document.createElementNS(ns, t);
  for (const k in a) e.setAttribute(k, a[k]);
  $("g").appendChild(e);
  return e;
}
function opts(sel, keep) {
  const v = $(sel).value;
  $(sel).innerHTML = Object.keys(N)
    .sort()
    .map((n) => `<option>${n}</option>`)
    .join("");
  if (keep && N[v]) $(sel).value = v;
}
function refreshUI() {
  ["start", "delnode", "eu", "ev"].forEach((s) => opts(s, true));
  {
    const v = $("start").value;
    $("start").innerHTML =
      '<option value="">(otomatis)</option>' +
      Object.keys(N)
        .sort()
        .map((n) => `<option>${n}</option>`)
        .join("");
    if (v === "" || N[v]) $("start").value = v;
  }
  if ($("start").value && !N[$("start").value]) $("start").value = "";
  $("tb").innerHTML = E.map(
    (e, k) =>
      `<tr><td>${e[0]}-${e[1]}</td><td><input type="number" min="1" value="${e[2]}" onchange="E[${k}][2]=+this.value;hitung()"></td><td><button class="del" onclick="delEdge(${k})">hapus</button></td></tr>`,
  ).join("");
}
function draw() {
  $("g").innerHTML = "";
  E.forEach(([a, b, w]) => {
    const c = cnt[key(a, b)] || 0;
    el("line", {
      x1: N[a][0],
      y1: N[a][1],
      x2: N[b][0],
      y2: N[b][1],
      stroke: c > 1 ? "var(--rep)" : c == 1 ? "var(--ok)" : "var(--line)",
      "stroke-width": 4,
    });
    const t = el("text", {
      x: (N[a][0] + N[b][0]) / 2,
      y: (N[a][1] + N[b][1]) / 2 - 4,
      "font-size": 10,
      "text-anchor": "middle",
      fill: "currentColor",
    });
    t.textContent = w;
  });
  for (const n in N) {
    const c = el("circle", {
      cx: N[n][0],
      cy: N[n][1],
      r: 12,
      fill: route[i] == n ? "gold" : "var(--bg)",
      stroke: "currentColor",
      "data-n": n,
      style: "cursor:grab",
    });
    const t = el("text", {
      x: N[n][0],
      y: N[n][1] + 4,
      "font-size": 12,
      "text-anchor": "middle",
      fill: route[i] == n ? "#000" : "currentColor",
      "pointer-events": "none",
    });
    t.textContent = n;
  }
}
function jarak() {
  let s = 0;
  const w = {};
  E.forEach((e) => (w[key(e[0], e[1])] = e[2]));
  for (let k = 0; k < i; k++) s += w[key(route[k], route[k + 1])] || 0;
  return s;
}
function go() {
  if (i >= route.length - 1) {
    stop();
    return;
  }
  i++;
  const k = key(route[i - 1], route[i]);
  cnt[k] = (cnt[k] || 0) + 1;
  upd();
}
function upd() {
  draw();
  $("info").textContent = route.length
    ? `langkah ${i}/${route.length - 1} | di ${route[i]} | ${jarak()} m`
    : "";
}
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "Putar";
}
function rst() {
  stop();
  i = 0;
  cnt = {};
  upd();
}
$("play").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  if (i >= route.length - 1) rst();
  $("play").textContent = "Jeda";
  timer = setInterval(go, 700);
};
$("step").onclick = go;
$("reset").onclick = rst;

// --- ubah graf ---
function pt(ev) {
  const s = $("g"),
    p = s.createSVGPoint();
  p.x = ev.clientX;
  p.y = ev.clientY;
  const q = p.matrixTransform(s.getScreenCTM().inverse());
  return [Math.round(q.x), Math.round(q.y)];
}
$("addnode").onclick = () => {
  addMode = !addMode;
  $("addnode").classList.toggle("on", addMode);
  msg(addMode ? "Klik di peta untuk menaruh simpul baru." : "");
};
$("g").addEventListener("pointerdown", (ev) => {
  const n = ev.target.getAttribute && ev.target.getAttribute("data-n");
  if (n) {
    drag = n;
    $("g").setPointerCapture(ev.pointerId);
    return;
  }
  if (addMode) {
    const name = nextName();
    if (!name) {
      msg("Nama simpul A-Z sudah habis.");
      return;
    }
    N[name] = pt(ev);
    addMode = false;
    $("addnode").classList.remove("on");
    refreshUI();
    draw();
    msg(`Simpul ${name} ditambahkan. Hubungkan dengan "+ Ruas".`);
  }
});
$("g").addEventListener("pointermove", (ev) => {
  if (drag) {
    N[drag] = pt(ev);
    draw();
  }
});
$("g").addEventListener("pointerup", () => {
  drag = null;
});
function nextName() {
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (!N[c]) return c;
  return null;
}
$("addedge").onclick = () => {
  const u = $("eu").value,
    v = $("ev").value,
    w = +$("ew").value;
  if (u === v) return msg("Pilih dua simpul yang berbeda.");
  if (!(w > 0)) return msg("Jarak harus lebih dari 0.");
  if (E.some((e) => key(e[0], e[1]) === key(u, v)))
    return msg(`Ruas ${u}-${v} sudah ada (satu ruas per pasangan simpul).`);
  E.push([u, v, w]);
  msg(`Ruas ${u}-${v} ditambahkan.`);
  changed();
};
function delEdge(k) {
  const e = E.splice(k, 1)[0];
  msg(`Ruas ${e[0]}-${e[1]} dihapus.`);
  changed();
}
$("delnodeb").onclick = () => {
  const n = $("delnode").value;
  if (!n) return;
  delete N[n];
  E = E.filter((e) => e[0] !== n && e[1] !== n);
  msg(`Simpul ${n} dan ruasnya dihapus.`);
  changed();
};
$("resetgraf").onclick = () => {
  N = JSON.parse(JSON.stringify(N0));
  E = JSON.parse(JSON.stringify(E0));
  msg("Graf dikembalikan ke data awal.");
  changed();
};
function changed() {
  refreshUI();
  hitung();
}

async function hitung() {
  const used = new Set(E.flatMap((e) => [e[0], e[1]]));
  let d;
  try {
    const r = await fetch("/api/analisis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ edges: E, mode: $("mode").value, start: $("start").value }),
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    d = await r.json();
  } catch (err) {
    // server mati / alamat salah: kosongkan hasil lama dan tetap gambar ulang graf
    route = [];
    $("alt").innerHTML = "";
    $("hasil").textContent = `Gagal menghubungi server Python (${err.message}). Pastikan "python app.py" masih berjalan, lalu buka http://127.0.0.1:5000`;
    rst();
    return;
  }
  route = [];
  $("alt").innerHTML = "";
  if (d.error) {
    $("hasil").textContent = d.error;
    rst();
    return;
  }
  const lone = Object.keys(N).filter((n) => !used.has(n));
  const J = {
    "lintasan-lain": `Lintasan Euler murni hanya mungkin dari simpul ganjil (${d.odd.join(", ")}). Dari titik awal ini sebagian jalan harus diulang.`,
    sirkuit: "Ada SIRKUIT Euler (semua derajat genap).",
    lintasan: "Ada LINTASAN Euler (tepat 2 simpul ganjil).",
    "tidak ada": `Tidak ada lintasan maupun sirkuit Euler (${d.odd.length} simpul ganjil), sebagian jalan harus diulang.`,
  };
  $("hasil").innerHTML =
    `<b>${J[d.jenis]}</b><br>Derajat: ${d.nodes.map((n) => n + "=" + d.degrees[n]).join(", ")}<br>Jumlah derajat ${d.degree_sum} = 2 x ${d.n_edges} sisi<br>Simpul ganjil: ${d.odd.join(", ") || "-"}<br>Total bobot: ${d.total} m + tambahan ${d.extra} m = <b>${d.route_total} m</b><br><span class="mut">Rute: ${d.route.join(" → ")}</span>` +
    (lone.length
      ? `<br><span class="mut">Simpul tanpa ruas (diabaikan): ${lone.join(", ")}</span>`
      : "");
  $("alt").innerHTML = d.alternatives.length
    ? "<tr><th>Awal-akhir</th><th>Diulang</th><th>+m</th><th>Total</th></tr>" +
      d.alternatives
        .map(
          (a) =>
            `<tr><td>${a.ends.join("-")}</td><td>${a.repeat.join(", ")}</td><td>${a.extra}</td><td>${a.total}</td></tr>`,
        )
        .join("")
    : "";
  route = d.route;
  rst();
}
$("hitung").onclick = hitung;
$("mode").onchange = hitung;
$("start").onchange = hitung;
refreshUI();
$("start").value = "D";
draw();
hitung();