import os
import json
import fitz  # pymupdf
import faiss
import numpy as np
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from sentence_transformers import SentenceTransformer
from groq import Groq

app = Flask(__name__)
CORS(app)

# Stato globale (in memoria per semplicità)
stato = {
    "chunk": [],
    "pagine": [],
    "indice": None,
    "modello": None,
    "pronto": False,
    "totale_pagine": 0
}

client = Groq()  # legge GROQ_API_KEY dall'ambiente

# ───────────────────────────────────────────
# 1. LEGGI IL PDF
# ───────────────────────────────────────────
def leggi_pdf(path):
    doc = fitz.open(path)
    pagine = []
    for i, pagina in enumerate(doc):
        testo = pagina.get_text()
        if testo.strip():
            pagine.append({"pagina": i + 1, "testo": testo})
    return pagine

# ───────────────────────────────────────────
# 2. CREA CHUNK CON RIFERIMENTO ALLA PAGINA
# ───────────────────────────────────────────
def crea_chunk(pagine, dimensione=600, sovrapposizione=80):
    chunk = []
    testo_completo = " ".join([p["testo"] for p in pagine])
    parole = testo_completo.split()
    i = 0
    while i < len(parole):
        pezzo = " ".join(parole[i:i + dimensione])
        chunk.append(pezzo)
        i += dimensione - sovrapposizione
    return chunk

# ───────────────────────────────────────────
# 3. RICERCA SEMANTICA
# ───────────────────────────────────────────
def cerca_semantico(domanda, top_k=8):
    embedding = stato["modello"].encode([domanda]).astype("float32")
    _, indici = stato["indice"].search(embedding, top_k)
    return [stato["chunk"][i] for i in indici[0]]

# ───────────────────────────────────────────
# ROUTE: carica il PDF
# ───────────────────────────────────────────
@app.route("/carica", methods=["POST"])
def carica():
    data = request.json
    path = data.get("path", "").strip()
    
    print(f"Carico il PDF da: {path}")

    if not os.path.exists(path):
        return jsonify({"errore": f"File non trovato: {path}"}), 400

    print("Leggo il PDF...")
    pagine = leggi_pdf(path)
    stato["pagine"] = pagine
    stato["totale_pagine"] = max(p["pagina"] for p in pagine)

    print(f"  {len(pagine)} pagine trovate")
    print("Creo i chunk...")
    chunk = crea_chunk(pagine)
    stato["chunk"] = chunk
    print(f"  {len(chunk)} chunk creati")

    print("Carico il modello di embedding...")
    if stato["modello"] is None:
        stato["modello"] = SentenceTransformer("all-MiniLM-L6-v2")

    print("Creo gli embeddings (potrebbe richiedere qualche minuto)...")
    embeddings = stato["modello"].encode(chunk, show_progress_bar=True).astype("float32")
    indice = faiss.IndexFlatL2(embeddings.shape[1])
    indice.add(embeddings)
    stato["indice"] = indice
    stato["pronto"] = True

    print("✅ Pronto!")
    return jsonify({
        "ok": True,
        "pagine": stato["totale_pagine"],
        "chunk": len(chunk)
    })

# ───────────────────────────────────────────
# ROUTE: domanda semantica
# ───────────────────────────────────────────
@app.route("/domanda", methods=["POST"])
def domanda():
    if not stato["pronto"]:
        return jsonify({"errore": "Nessun PDF caricato"}), 400

    data = request.json
    testo_domanda = data.get("domanda", "").strip()

    if not testo_domanda:
        return jsonify({"errore": "Domanda vuota"}), 400

    contesto = cerca_semantico(testo_domanda)
    testo_contesto = "\n\n".join(contesto)

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {
                "role": "system",
                "content": (
                    "Sei un esperto tecnico. "
                    "Rispondi SOLO basandoti sul contesto fornito. "
                    "Se la risposta non è nel contesto, dì esattamente: "
                    "'Non ho trovato questa informazione nel manuale.' "
                    "Non inventare mai. Rispondi in italiano, in modo chiaro e pratico. "
                    "Usa elenchi puntati quando utile."
                )
            },
            {
                "role": "user",
                "content": f"Contesto estratto dal manuale:\n{testo_contesto}\n\nDomanda: {testo_domanda}"
            }
        ]
    )

    return jsonify({"risposta": response.choices[0].message.content})

# ───────────────────────────────────────────
# ROUTE: riassumi per pagine
# ───────────────────────────────────────────
@app.route("/capitolo", methods=["POST"])
def capitolo():
    if not stato["pronto"]:
        return jsonify({"errore": "Nessun PDF caricato"}), 400

    data = request.json
    da = int(data.get("da", 1))
    a = int(data.get("a", 10))

    pagine_selezionate = [
        p["testo"] for p in stato["pagine"]
        if da <= p["pagina"] <= a
    ]

    if not pagine_selezionate:
        return jsonify({"errore": "Nessuna pagina trovata in questo intervallo"}), 400

    testo = " ".join(pagine_selezionate)
    parole = testo.split()[:3500]
    testo_troncato = " ".join(parole)

    response = client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[
            {
                "role": "system",
                "content": (
                    "Sei un esperto tecnico che aiuta a studiare un manuale. "
                    "Riassumi il testo in modo strutturato: "
                    "prima un paragrafo introduttivo, poi i concetti chiave come elenco puntato, "
                    "poi eventuali punti di attenzione. "
                    "Rispondi in italiano."
                )
            },
            {
                "role": "user",
                "content": (
                    f"Riassumi il contenuto delle pagine {da}–{a} di questo manuale tecnico:\n\n"
                    f"{testo_troncato}"
                )
            }
        ]
    )

    return jsonify({
        "risposta": response.choices[0].message.content,
        "pagine_usate": len(pagine_selezionate),
        "parole_inviate": len(parole)
    })

# ───────────────────────────────────────────
# ROUTE: stato del sistema
# ───────────────────────────────────────────
@app.route("/stato", methods=["GET"])
def get_stato():
    return jsonify({
        "pronto": stato["pronto"],
        "totale_pagine": stato["totale_pagine"],
        "chunk": len(stato["chunk"])
    })
    
@app.route("/")
def index():
    return send_from_directory(".", "index.html")

@app.route("/<path:filename>")
def static_files(filename):
    return send_from_directory(".", filename)

if __name__ == "__main__":
    print("Server avviato su http://localhost:5000")
    app.run(debug=False, port=5000, host="127.0.0.1")
