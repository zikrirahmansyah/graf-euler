// =====================================================================
// App.js : tampilan, animasi, dan edit graf.
// Semua PERHITUNGAN Euler dilakukan Python lewat fetch("/api/analisis").
//
// Alur: ubah graf (N, E) -> hitung() kirim ke Python -> terima rute -> animasi di draw()
//
// DAFTAR ISI
//   1. DATA GRAF         (di sini letak simpul & ruas jalan)
//   2. STATE & PEMBANTU
//   3. MENGGAMBAR GRAF
//   4. ANIMASI RUTE
//   5. MENGUBAH GRAF
//   6. MEMANGGIL PYTHON & MENAMPILKAN HASIL
//   7. START
// =====================================================================

// ---------------------------------------------------------------------
// 1. DATA GRAF
// ---------------------------------------------------------------------

// Posisi simpul di layar (x, y) -- hanya untuk gambar, tidak dipakai menghitung.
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

// RUAS JALAN: [simpul1, simpul2, jarak dalam meter]. 16 ruas, total 1262 m.
// Inilah data yang dikirim ke Python untuk dianalisis.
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

// Salinan yang bisa diubah pengguna (N0/E0 tetap sebagai data awal untuk "reset").
let N = JSON.parse(JSON.stringify(N0));
let E = JSON.parse(JSON.stringify(E0));

// ---------------------------------------------------------------------
// 2. STATE & PEMBANTU
// ---------------------------------------------------------------------
const $ = (id) => document.getElementById(id);
const SVG_NS = "http://www.w3.org/2000/svg";

let route = []; // urutan simpul rute dari Python, mis. ["D","E","L",...]
let step = 0; // posisi animasi saat ini (indeks di route)
let timer = null; // id setInterval animasi (null = berhenti)
let visits = {}; // berapa kali tiap ruas sudah dilewati, mis. {"A-B": 1}
let addMode = false; // true saat mode "tambah simpul" aktif
let dragging = null; // nama simpul yang sedang digeser

// Kunci unik ruas tak berarah: key("B","A") == key("A","B") == "A-B"
const key = (a, b) => [a, b].sort().join("-");

// Tampilkan pesan kecil di bawah panel edit
const msg = (teks) => {
  $("msg").textContent = teks;
};

// Buat elemen SVG dan langsung dipasang ke kanvas #g
function el(tag, attrs) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  $("g").appendChild(e);
  return e;
}

// ---------------------------------------------------------------------
// 3. MENGGAMBAR GRAF
// ---------------------------------------------------------------------

// Daftar <option> nama simpul (urut abjad) untuk sebuah <select>
const namaSimpulHTML = () =>
  Object.keys(N)
    .sort()
    .map((n) => `<option>${n}</option>`)
    .join("");

// Isi ulang satu dropdown simpul; pertahankan pilihan lama bila simpulnya masih ada
function isiDropdown(id) {
  const pilihanLama = $(id).value;
  $(id).innerHTML = namaSimpulHTML();
  if (N[pilihanLama]) $(id).value = pilihanLama;
}

// Perbarui semua dropdown dan tabel ruas setelah graf berubah
function refreshUI() {
  ["start", "delnode", "eu", "ev"].forEach(isiDropdown);

  // Dropdown depot punya pilihan tambahan "(otomatis)" (nilai kosong)
  const depotLama = $("start").value;
  $("start").innerHTML = '<option value="">(otomatis)</option>' + namaSimpulHTML();
  if (depotLama === "" || N[depotLama]) $("start").value = depotLama;
  if ($("start").value && !N[$("start").value]) $("start").value = "";

  // Tabel ruas: jarak bisa diedit langsung, tombol hapus per baris
  $("tb").innerHTML = E.map(
    ([a, b, jarak], k) =>
      `<tr><td>${a}-${b}</td>` +
      `<td><input type="number" min="1" value="${jarak}" onchange="E[${k}][2]=+this.value;hitung()"></td>` +
      `<td><button class="del" onclick="delEdge(${k})">hapus</button></td></tr>`,
  ).join("");
}

// Gambar ulang seluruh graf: ruas (garis + label jarak), lalu simpul
function draw() {
  $("g").innerHTML = "";

  // --- ruas ---
  E.forEach(([a, b, jarak]) => {
    const dilewati = visits[key(a, b)] || 0;
    // abu-abu = belum dilewati, hijau = 1x, merah = diulang (>1x)
    const warna = dilewati > 1 ? "var(--rep)" : dilewati == 1 ? "var(--ok)" : "var(--line)";
    el("line", {
      x1: N[a][0],
      y1: N[a][1],
      x2: N[b][0],
      y2: N[b][1],
      stroke: warna,
      "stroke-width": 4,
    });
    const label = el("text", {
      x: (N[a][0] + N[b][0]) / 2,
      y: (N[a][1] + N[b][1]) / 2 - 4,
      "font-size": 10,
      "text-anchor": "middle",
      fill: "currentColor",
    });
    label.textContent = jarak;
  });

  // --- simpul (kuning = posisi kurir saat ini) ---
  for (const n in N) {
    const aktif = route[step] == n;
    el("circle", {
      cx: N[n][0],
      cy: N[n][1],
      r: 12,
      fill: aktif ? "gold" : "var(--bg)",
      stroke: "currentColor",
      "data-n": n,
      style: "cursor:grab",
    });
    const nama = el("text", {
      x: N[n][0],
      y: N[n][1] + 4,
      "font-size": 12,
      "text-anchor": "middle",
      fill: aktif ? "#000" : "currentColor",
      "pointer-events": "none",
    });
    nama.textContent = n;
  }
}

// ---------------------------------------------------------------------
// 4. ANIMASI RUTE
// ---------------------------------------------------------------------

// Jarak yang sudah ditempuh sampai langkah 'step'
function jarakTempuh() {
  const bobot = {};
  E.forEach(([a, b, jarak]) => (bobot[key(a, b)] = jarak));
  let total = 0;
  for (let k = 0; k < step; k++) total += bobot[key(route[k], route[k + 1])] || 0;
  return total;
}

// Maju satu langkah; berhenti kalau rute sudah habis
function go() {
  if (step >= route.length - 1) {
    stop();
    return;
  }
  step++;
  const k = key(route[step - 1], route[step]);
  visits[k] = (visits[k] || 0) + 1;
  upd();
}

// Gambar ulang + perbarui teks "langkah x/y | di ... | ... m"
function upd() {
  draw();
  $("info").textContent = route.length
    ? `langkah ${step}/${route.length - 1} | di ${route[step]} | ${jarakTempuh()} m`
    : "";
}

function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "Putar";
}

// Kembali ke awal rute
function rst() {
  stop();
  step = 0;
  visits = {};
  upd();
}

$("play").onclick = () => {
  if (timer) {
    stop();
    return;
  }
  if (step >= route.length - 1) rst();
  $("play").textContent = "Jeda";
  timer = setInterval(go, 700);
};
$("step").onclick = go;
$("reset").onclick = rst;

// ---------------------------------------------------------------------
// 5. MENGUBAH GRAF (tambah/geser/hapus simpul, tambah/hapus ruas)
// ---------------------------------------------------------------------

// Koordinat klik mouse -> koordinat di dalam SVG
function titikSVG(ev) {
  const svg = $("g");
  const p = svg.createSVGPoint();
  p.x = ev.clientX;
  p.y = ev.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse());
  return [Math.round(q.x), Math.round(q.y)];
}

// Nama simpul baru: huruf A-Z pertama yang belum terpakai
function namaBerikutnya() {
  for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (!N[c]) return c;
  return null;
}

// Setelah graf berubah: perbarui UI lalu minta Python menghitung ulang
function changed() {
  refreshUI();
  hitung();
}

// --- tambah simpul ---
$("addnode").onclick = () => {
  addMode = !addMode;
  $("addnode").classList.toggle("on", addMode);
  msg(addMode ? "Klik di peta untuk menaruh simpul baru." : "");
};

// --- klik simpul = mulai geser; klik kosong saat addMode = taruh simpul baru ---
$("g").addEventListener("pointerdown", (ev) => {
  const n = ev.target.getAttribute && ev.target.getAttribute("data-n");
  if (n) {
    dragging = n;
    $("g").setPointerCapture(ev.pointerId);
    return;
  }
  if (addMode) {
    const nama = namaBerikutnya();
    if (!nama) {
      msg("Nama simpul A-Z sudah habis.");
      return;
    }
    N[nama] = titikSVG(ev);
    addMode = false;
    $("addnode").classList.remove("on");
    refreshUI();
    draw();
    msg(`Simpul ${nama} ditambahkan. Hubungkan dengan "+ Ruas".`);
  }
});
$("g").addEventListener("pointermove", (ev) => {
  if (dragging) {
    N[dragging] = titikSVG(ev);
    draw();
  }
});
$("g").addEventListener("pointerup", () => {
  dragging = null;
});

// --- tambah ruas ---
$("addedge").onclick = () => {
  const u = $("eu").value;
  const v = $("ev").value;
  const jarak = +$("ew").value;
  if (u === v) return msg("Pilih dua simpul yang berbeda.");
  if (!(jarak > 0)) return msg("Jarak harus lebih dari 0.");
  if (E.some((e) => key(e[0], e[1]) === key(u, v)))
    return msg(`Ruas ${u}-${v} sudah ada (satu ruas per pasangan simpul).`);
  E.push([u, v, jarak]);
  msg(`Ruas ${u}-${v} ditambahkan.`);
  changed();
};

// --- hapus ruas (dipanggil dari tombol "hapus" di tabel) ---
function delEdge(k) {
  const [a, b] = E.splice(k, 1)[0];
  msg(`Ruas ${a}-${b} dihapus.`);
  changed();
}

// --- hapus simpul beserta semua ruas yang terhubung ---
$("delnodeb").onclick = () => {
  const n = $("delnode").value;
  if (!n) return;
  delete N[n];
  E = E.filter((e) => e[0] !== n && e[1] !== n);
  msg(`Simpul ${n} dan ruasnya dihapus.`);
  changed();
};

// --- kembalikan graf ke data awal ---
$("resetgraf").onclick = () => {
  N = JSON.parse(JSON.stringify(N0));
  E = JSON.parse(JSON.stringify(E0));
  msg("Graf dikembalikan ke data awal.");
  changed();
};

// ---------------------------------------------------------------------
// 6. MEMANGGIL PYTHON & MENAMPILKAN HASIL
// ---------------------------------------------------------------------

// Kirim ruas + mode + depot ke Flask (app.py -> euler_core.analyze). Hasil berupa JSON.
async function ambilAnalisis() {
  const r = await fetch("/api/analisis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ edges: E, mode: $("mode").value, start: $("start").value }),
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

// Kalimat jenis hasil sesuai jawaban Python (d.jenis)
function kalimatJenis(d) {
  return {
    "lintasan-lain": `Lintasan Euler murni hanya mungkin dari simpul ganjil (${d.odd.join(", ")}). Dari titik awal ini sebagian jalan harus diulang.`,
    sirkuit: "Ada SIRKUIT Euler (semua derajat genap).",
    lintasan: "Ada LINTASAN Euler (tepat 2 simpul ganjil).",
    "tidak ada": `Tidak ada lintasan maupun sirkuit Euler (${d.odd.length} simpul ganjil), sebagian jalan harus diulang.`,
  }[d.jenis];
}

// Tampilkan ringkasan: derajat, simpul ganjil, total jarak, rute
function tampilkanHasil(d) {
  const dipakai = new Set(E.flatMap((e) => [e[0], e[1]]));
  const tanpaRuas = Object.keys(N).filter((n) => !dipakai.has(n));
  const derajat = d.nodes.map((n) => n + "=" + d.degrees[n]).join(", ");

  $("hasil").innerHTML =
    `<b>${kalimatJenis(d)}</b>` +
    `<br>Derajat: ${derajat}` +
    `<br>Jumlah derajat ${d.degree_sum} = 2 x ${d.n_edges} sisi` +
    `<br>Simpul ganjil: ${d.odd.join(", ") || "-"}` +
    `<br>Total bobot: ${d.total} m + tambahan ${d.extra} m = <b>${d.route_total} m</b>` +
    `<br><span class="mut">Rute: ${d.route.join(" → ")}</span>` +
    (tanpaRuas.length
      ? `<br><span class="mut">Simpul tanpa ruas (diabaikan): ${tanpaRuas.join(", ")}</span>`
      : "");
}

// Tabel alternatif (rute terbaik lain dan jalan yang diulang)
function tampilkanAlternatif(alternatif) {
  $("alt").innerHTML = alternatif.length
    ? "<tr><th>Awal-akhir</th><th>Diulang</th><th>+m</th><th>Total</th></tr>" +
      alternatif
        .map(
          (a) =>
            `<tr><td>${a.ends.join("-")}</td><td>${a.repeat.join(", ")}</td><td>${a.extra}</td><td>${a.total}</td></tr>`,
        )
        .join("")
    : "";
}

// Fungsi utama: minta Python menghitung, lalu tampilkan & siapkan animasi
async function hitung() {
  let d;
  try {
    d = await ambilAnalisis();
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

  tampilkanHasil(d);
  tampilkanAlternatif(d.alternatives);
  route = d.route;
  rst();
}

// ---------------------------------------------------------------------
// 7. START
// ---------------------------------------------------------------------
$("hitung").onclick = hitung;
$("mode").onchange = hitung;
$("start").onchange = hitung;

refreshUI();
$("start").value = "D"; // depot awal
draw();
hitung();