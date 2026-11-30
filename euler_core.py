"""Logika Euler / rute terpendek (dipakai oleh app.py). Tidak ada kode web di sini."""
import itertools
import networkx as nx


def pairings(nodes):
    if not nodes:
        yield []
        return
    a = nodes[0]
    for i in range(1, len(nodes)):
        for p in pairings(nodes[1:i] + nodes[i + 1:]):
            yield [(a, nodes[i])] + p


def _build(edges):
    g = nx.Graph()
    for u, v, w in edges:
        g.add_edge(u, v, weight=float(w))
    return g


def _multigraph(g, pairs):
    mg = nx.MultiGraph(g)
    for a, b in pairs:
        path = nx.dijkstra_path(g, a, b, weight="weight")
        for u, v in zip(path, path[1:]):
            mg.add_edge(u, v, weight=g[u][v]["weight"])
    return mg


def _route_path(mg, source):
    p = list(nx.eulerian_path(mg, source=source))
    return [p[0][0]] + [v for _, v in p]


def _route_circuit(mg, source):
    return [u for u, _ in nx.eulerian_circuit(mg, source=source)] + [source]


def analyze(edges, mode="terbuka", start=None, top=8):
    """edges: [[u, v, jarak], ...]; mode: 'terbuka' atau 'tertutup'."""
    g = _build(edges)
    start_given = start if start else None
    if g.number_of_nodes() == 0 or not nx.is_connected(g):
        return {"error": "Graf kosong atau tidak terhubung, teorema Euler tidak berlaku."}
    nodes = sorted(g)
    start = start if start in g else nodes[0]
    total = sum(d["weight"] for *_, d in g.edges(data=True))
    odd = sorted(n for n in g if g.degree(n) % 2)
    out = {
        "nodes": nodes, "n_edges": g.number_of_edges(), "total": total,
        "degrees": {n: g.degree(n) for n in nodes}, "odd": odd,
        "degree_sum": sum(d for _, d in g.degree()), "alternatives": [],
    }
    if not odd:
        mg = nx.MultiGraph(g)
        out.update(jenis="sirkuit", route=_route_circuit(mg, start), extra=0)
    elif len(odd) == 2 and (mode != "terbuka" or start_given is None or start_given in odd):
        s0 = start_given if start_given in odd else odd[0]
        out.update(jenis="lintasan", route=_route_path(nx.MultiGraph(g), s0), extra=0)
    elif mode == "terbuka" and start_given in g:
        # titik awal dipilih pengguna: cari titik akhir terbaik (T-join minimum)
        out["jenis"] = "tidak ada" if len(odd) > 2 else "lintasan-lain"
        dist = dict(nx.all_pairs_dijkstra_path_length(g, weight="weight"))
        s = start_given
        opts = []
        for t in nodes:
            T = sorted(set(odd) ^ {s, t}) if t != s else list(odd)
            for p in pairings(T):
                opts.append((sum(dist[a][b] for a, b in p), t, p))
        opts.sort(key=lambda x: x[0])
        for c_, t, p in opts[:top]:
            out["alternatives"].append({"ends": [s, t], "repeat": ["-".join(x) for x in p] or ["-"],
                                        "extra": c_, "total": total + c_})
        c_, t, p = opts[0]
        mg = _multigraph(g, p)
        out.update(route=_route_circuit(mg, s) if t == s else _route_path(mg, s), extra=c_)
    else:
        out["jenis"] = "tidak ada"
        dist = dict(nx.all_pairs_dijkstra_path_length(g, weight="weight"))
        if mode == "terbuka":
            opts = []
            for lv in itertools.combinations(odd, 2):
                rest = [n for n in odd if n not in lv]
                for p in pairings(rest):
                    opts.append((sum(dist[a][b] for a, b in p), list(lv), p))
            opts.sort(key=lambda x: x[0])
            for c, lv, p in opts[:top]:
                out["alternatives"].append({"ends": lv, "repeat": ["-".join(x) for x in p],
                                            "extra": c, "total": total + c})
            c, lv, p = opts[0]
            out.update(route=_route_path(_multigraph(g, p), lv[0]), extra=c)
        else:
            opts = sorted(((sum(dist[a][b] for a, b in p), p) for p in pairings(odd)),
                          key=lambda x: x[0])
            for c, p in opts[:top]:
                out["alternatives"].append({"ends": [start], "repeat": ["-".join(x) for x in p],
                                            "extra": c, "total": total + c})
            c, p = opts[0]
            out.update(route=_route_circuit(_multigraph(g, p), start), extra=c)
    out["route_total"] = out["total"] + out["extra"]
    return out


if __name__ == "__main__":
    # uji cepat di terminal: python euler_core.py
    E = [("A","B",66),("B","C",19),("A","E",69),("E","D",22),("D","K",78),("K","J",36),
         ("J","I",24),("I","H",184),("H","G",116),("G","F",93),("I","F",130),("B","F",88),
         ("C","J",185),("C","D",85)]
    for m in ("terbuka", "tertutup"):
        d = analyze(E, m, "D")
        print(m, "|", d["jenis"], "| ganjil:", d["odd"], "| total rute:", d["route_total"], "m")
        print("  ", " -> ".join(d["route"]))