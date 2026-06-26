READM# Manuale AI — PDF Question & Answer Tool

Un tool che permette di fare domande su un manuale tecnico in PDF e ottenere risposte precise, costruito con Python, Groq e un'interfaccia web.

Costruito durante una sessione di AI engineering pratico.

---

## Cosa fa

- Carica un PDF di qualsiasi dimensione e lo indicizza
- **Modalità Domanda** — fai una domanda specifica, il sistema trova i passaggi rilevanti e risponde
- **Modalità Capitolo** — inserisci un intervallo di pagine e ottieni un riassunto strutturato

---

## Stack

| Componente | Tecnologia |
|---|---|
| LLM | Groq API (llama-3.3-70b-versatile) |
| Embedding | sentence-transformers (all-MiniLM-L6-v2) |
| Ricerca semantica | FAISS |
| Lettura PDF | PyMuPDF (fitz) |
| Server | Flask |
| Frontend | HTML + JS vanilla |

---

## Prerequisiti

- Python 3.10 o superiore
- Un account Groq con API key gratuita → [console.groq.com](https://console.groq.com)

---

## Setup da zero

### 1. Clona il repo

```bash
git clone https://github.com/tuo-username/tuo-repo.git
cd tuo-repo
```

### 2. Crea il virtual environment

```bash
python3 -m venv ~/ai-eng
```

### 3. Attiva il venv

```bash
source ~/ai-eng/bin/activate
```

Devi farlo ogni volta che apri un nuovo terminale. Vedrai `(ai-eng)` nel prompt quando è attivo.

### 4. Installa le dipendenze

```bash
pip install flask flask-cors pymupdf sentence-transformers faiss-cpu groq
```

`sentence-transformers` è pesante — ci vorrà qualche minuto.

### 5. Configura la API key

```bash
export GROQ_API_KEY="gsk_la-tua-key-qui"
```

Per non doverlo ripetere ogni volta, aggiungila al profilo shell:

```bash
echo 'export GROQ_API_KEY="gsk_la-tua-key-qui"' >> ~/.zshrc
source ~/.zshrc
```

---

## Avvio

Ogni volta che vuoi usare il tool:

```bash
# 1. Attiva il venv (se non è già attivo)
source ~/ai-eng/bin/activate

# 2. Vai nella cartella del progetto
cd ~/ai-eng-project

# 3. Avvia il server
python3 server.py
```

Il server parte su `http://localhost:5000`.

Apri il browser e vai su:

```
http://localhost:5000
```

---

## Utilizzo

1. Inserisci il percorso del PDF nel campo in alto a sinistra
2. Clicca **Carica e indicizza** — la prima volta ci vuole qualche minuto (costruisce gli embeddings)
3. Scegli la modalità:
   - **🔍 Domanda** — scrivi una domanda e premi Invio
   - **📄 Capitolo** — inserisci l'intervallo di pagine e clicca Riassumi

---

## Struttura del progetto

```
ai-eng-project/
├── server.py       # Backend Flask — gestisce PDF, embeddings, chiamate Groq
├── index.html      # Frontend — interfaccia web con due modalità
└── README.md       # Questo file
```

---

## Come funziona (in breve)

```
PDF → fitz → testo grezzo
testo → chunk da 600 parole con sovrapposizione
chunk → sentence-transformers → vettori numerici
vettori → FAISS → indice ricercabile

Domanda utente → vettore → FAISS cerca i 8 chunk più simili
chunk rilevanti + domanda → Groq API → risposta in italiano
```

---

## Prossimi miglioramenti

- [ ] Rilevamento automatico dei capitoli dal PDF (font size detection con fitz)
- [ ] Upload del PDF via interfaccia invece di percorso testuale
- [ ] Memoria della conversazione (history dei messaggi)
- [ ] Salvataggio dell'indice su disco (evita di ricalcolare ad ogni avvio)

---

## Note

- Il modello risponde solo in base al contenuto del PDF — non inventa
- Per PDF molto grandi (500+ pagine) l'indicizzazione iniziale richiede 3-5 minuti
- La API key Groq è gratuita e sufficiente per uso personale
