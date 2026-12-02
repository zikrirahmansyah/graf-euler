"""Logika teori Euler + rute terpendek (dipakai oleh app.py). 
"""
import itertools
import networkx as nx


# ---------------------------------------------------------------- Langkah 1
def build_graph(edges):
    """edges: [(u, v, jarak), ...] -> graf tak berarah berbobot (NetworkX)."""
    g = nx.Graph()
    for u, v, jarak in edges:
        g.add_edge(u, v, weight=float(jarak))
    return g


# ---------------------------------------------------------------- Langkah 4b
def semua_pasangan(simpul):
    """Hasilkan SEMUA cara memasangkan simpul (rekursif).
    Contoh 4 simpul [a,b,c,d] -> [(a,b),(c,d)], [(a,c),(b,d)], [(a,d),(b,c)].
    6 simpul ganjil -> 15 cara."""
    if not simpul:
        yield []
        return
    pertama = simpul[0]
    for k in range(1, len(simpul)):
        pasangan = (pertama, simpul[k])
        sisa = simpul[1:k] + simpul[k + 1:]
        for pasangan_sisa in semua_pasangan(sisa):
            yield [pasangan] + pasangan_sisa


def biaya_pasangan(pasangan, jarak):
    """Total jarak terpendek dari satu cara pemasangan."""
    return sum(jarak[a][b] for a, b in pasangan)


# ---------------------------------------------------------------- Langkah 4d
def tambah_ruas_ulang(g, pasangan):
    """Salin graf jadi MultiGraph, lalu GANDAKAN ruas sepanjang jalur terpendek
    (Dijkstra) tiap pasangan simpul ganjil. Hasilnya: semua derajat jadi genap."""
    mg = nx.MultiGraph(g)
    for a, b in pasangan:
        jalur = nx.dijkstra_path(g, a, b, weight="weight")
        for u, v in zip(jalur, jalur[1:]):
            mg.add_edge(u, v, weight=g[u][v]["weight"])
    return mg


# ---------------------------------------------------------------- Langkah 5
def rute_lintasan(mg, awal):
    """Urutan simpul lintasan Euler (Hierholzer) mulai dari 'awal'."""
    langkah = list(nx.eulerian_path(mg, source=awal))
    return [langkah[0][0]] + [v for _, v in langkah]


def rute_sirkuit(mg, awal):
    """Urutan simpul sirkuit Euler (kembali ke 'awal')."""
    return [u for u, _ in nx.eulerian_circuit(mg, source=awal)] + [awal]


# ---------------------------------------------------------------- Pembantu
def _format_ulang(pasangan):
    """[('B','F'),('D','L')] -> ['B-F', 'D-L']"""
    return ["-".join(p) for p in pasangan]


def _alternatif(ujung, pasangan, biaya, total):
    return {"ends": ujung, "repeat": _format_ulang(pasangan) or ["-"],
            "extra": biaya, "total": total + biaya}


# ---------------------------------------------------------------- Utama
def analyze(edges, mode="terbuka", start=None, top=8):
    """edges: [[u, v, jarak], ...]; mode: 'terbuka' atau 'tertutup'; start: depot (opsional).
    Mengembalikan dict (dijadikan JSON oleh app.py)."""
    g = build_graph(edges)
    depot_dipilih = start if start else None  # None = pengguna pilih "(otomatis)"

    if g.number_of_nodes() == 0 or not nx.is_connected(g):
        return {"error": "Graf kosong atau tidak terhubung, teorema Euler tidak berlaku."}

    nodes = sorted(g)
    start = start if start in g else nodes[0]
    total = sum(d["weight"] for *_, d in g.edges(data=True))

    # Langkah 2: simpul berderajat ganjil
    odd = sorted(n for n in g if g.degree(n) % 2)

    out = {
        "nodes": nodes, "n_edges": g.number_of_edges(), "total": total,
        "degrees": {n: g.degree(n) for n in nodes}, "odd": odd,
        "degree_sum": sum(d for _, d in g.degree()), "alternatives": [],
    }

    # Langkah 3: teorema Euler
    if not odd:
        # KASUS 1: semua genap -> sirkuit Euler
        out.update(jenis="sirkuit", route=rute_sirkuit(nx.MultiGraph(g), start), extra=0)

    elif len(odd) == 2 and (mode != "terbuka" or depot_dipilih is None or depot_dipilih in odd):
        # KASUS 2: tepat 2 ganjil -> lintasan Euler (mulai dari salah satu simpul ganjil)
        awal = depot_dipilih if depot_dipilih in odd else odd[0]
        out.update(jenis="lintasan", route=rute_lintasan(nx.MultiGraph(g), awal), extra=0)

    elif mode == "terbuka" and depot_dipilih in g:
        # KASUS 3: rute terbuka, depot sudah dipilih pengguna -> cari titik akhir terbaik
        out["jenis"] = "tidak ada" if len(odd) > 2 else "lintasan-lain"
        jarak = dict(nx.all_pairs_dijkstra_path_length(g, weight="weight"))
        s = depot_dipilih
        pilihan = []  # (biaya, titik_akhir, pasangan)
        for t in nodes:
            # simpul yang harus dipasangkan = ganjil, kecuali ujung rute (s dan t)
            T = sorted(set(odd) ^ {s, t}) if t != s else list(odd)
            for pasangan in semua_pasangan(T):
                pilihan.append((biaya_pasangan(pasangan, jarak), t, pasangan))
        pilihan.sort(key=lambda x: x[0])

        for biaya, t, pasangan in pilihan[:top]:
            out["alternatives"].append(_alternatif([s, t], pasangan, biaya, total))

        biaya, t, pasangan = pilihan[0]
        mg = tambah_ruas_ulang(g, pasangan)
        rute = rute_sirkuit(mg, s) if t == s else rute_lintasan(mg, s)
        out.update(route=rute, extra=biaya)

    else:
        # KASUS 4: > 2 ganjil, depot otomatis (terbuka) atau rute tertutup
        out["jenis"] = "tidak ada"
        jarak = dict(nx.all_pairs_dijkstra_path_length(g, weight="weight"))

        if mode == "terbuka":
            # pilih 2 simpul ganjil sebagai ujung rute, sisanya dipasangkan
            pilihan = []  # (biaya, [awal, akhir], pasangan)
            for ujung in itertools.combinations(odd, 2):
                sisa = [n for n in odd if n not in ujung]
                for pasangan in semua_pasangan(sisa):
                    pilihan.append((biaya_pasangan(pasangan, jarak), list(ujung), pasangan))
            pilihan.sort(key=lambda x: x[0])

            for biaya, ujung, pasangan in pilihan[:top]:
                out["alternatives"].append({"ends": ujung, "repeat": _format_ulang(pasangan),
                                            "extra": biaya, "total": total + biaya})
            biaya, ujung, pasangan = pilihan[0]
            out.update(route=rute_lintasan(tambah_ruas_ulang(g, pasangan), ujung[0]), extra=biaya)

        else:
            # rute tertutup: semua simpul ganjil dipasangkan, kembali ke depot
            pilihan = sorted(((biaya_pasangan(p, jarak), p) for p in semua_pasangan(odd)),
                             key=lambda x: x[0])
            for biaya, pasangan in pilihan[:top]:
                out["alternatives"].append({"ends": [start], "repeat": _format_ulang(pasangan),
                                            "extra": biaya, "total": total + biaya})
            biaya, pasangan = pilihan[0]
            out.update(route=rute_sirkuit(tambah_ruas_ulang(g, pasangan), start), extra=biaya)

    out["route_total"] = out["total"] + out["extra"]
    return out


if __name__ == "__main__":
    # Data uji (sama dengan E0 di App.js)
    RUAS = [("A", "B", 66), ("B", "C", 19), ("A", "L", 19), ("L", "E", 51), ("L", "C", 66),
            ("E", "D", 22), ("D", "K", 78), ("K", "J", 36), ("J", "I", 24), ("I", "H", 184),
            ("H", "G", 116), ("G", "F", 93), ("I", "F", 130), ("B", "F", 88),
            ("C", "J", 185), ("C", "D", 85)]
    for m in ("terbuka", "tertutup"):
        d = analyze(RUAS, m, "D")
        print(m, "|", d["jenis"], "| ganjil:", d["odd"], "| total rute:", d["route_total"], "m")
        print("  ", " -> ".join(d["route"]))