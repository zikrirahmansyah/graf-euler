"""Backend Flask. Jalankan: python app.py  lalu buka http://127.0.0.1:5000
Butuh: pip install flask networkx"""
from flask import Flask, jsonify, request, send_from_directory
from euler_core import analyze

app = Flask(__name__, static_folder="static")


@app.get("/")
def index():
    return send_from_directory("static", "index.html")


@app.post("/api/analisis")
def api_analisis():
    d = request.get_json(force=True)
    edges = [(e[0], e[1], e[2]) for e in d.get("edges", [])]
    return jsonify(analyze(edges, d.get("mode", "terbuka"), d.get("start")))


if __name__ == "__main__":
    app.run(debug=True)
