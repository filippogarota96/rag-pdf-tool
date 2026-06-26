const SERVER = "http://127.0.0.1:5000";
let mode = "semantica";
let pronto = false;

// ── Controlla se il server è online ──
async function checkServer() {
  try {
    const r = await fetch(`${SERVER}/stato`);
    const d = await r.json();
    document.getElementById("serverBadge").textContent = "● online";
    document.getElementById("serverBadge").className = "badge online";
    if (d.pronto) aggiornaInfo(d);
  } catch {
    document.getElementById("serverBadge").textContent = "● offline";
    document.getElementById("serverBadge").className = "badge";
  }
}

setInterval(checkServer, 3000);
checkServer();

// ── Modalità ──
function setMode(m) {
  mode = m;
  document.getElementById("tabSemantica").className = "tab" + (m === "semantica" ? " active" : "");
  document.getElementById("tabCapitolo").className = "tab" + (m === "capitolo" ? " active" : "");
  document.getElementById("paginaPanel").style.display = m === "capitolo" ? "block" : "none";
  document.getElementById("inputBar").style.display = (m === "semantica" && pronto) ? "flex" : "none";
}

// ── Carica PDF ──
async function caricaPDF() {
  const path = document.getElementById("pdfPath").value.trim();
  if (!path) return setStatus("Inserisci il percorso del PDF", "warn");

  const btn = document.getElementById("loadBtn");
  btn.disabled = true;
  btn.textContent = "⏳ Elaborazione...";
  setStatus("Carico e indicizza il PDF — potrebbe richiedere qualche minuto...", "warn");

  try {
    const r = await fetch(`${SERVER}/carica`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path })
    });
    const d = await r.json();

    if (d.errore) {
      setStatus("Errore: " + d.errore, "err");
    } else {
      pronto = true;
      aggiornaInfo(d);
      setStatus(`✓ PDF caricato — ${d.pagine} pagine, ${d.chunk} chunk`, "ok");
      document.getElementById("emptyState").style.display = "none";
      if (mode === "semantica") document.getElementById("inputBar").style.display = "flex";
      aggiungiMessaggioAI(
        `✅ Manuale caricato con successo!\n\n` +
        `📄 **${d.pagine} pagine** indicizzate in **${d.chunk} chunk**.\n\n` +
        `Puoi usare due modalità:\n` +
        `• **🔍 Domanda** — fai una domanda specifica e il sistema trova i passaggi rilevanti\n` +
        `• **📄 Capitolo** — inserisci un intervallo di pagine per ottenere un riassunto strutturato`
      );
    }
  } catch (e) {
    setStatus("Impossibile connettersi al server. È avviato?", "err");
  }

  btn.disabled = false;
  btn.textContent = "⬆ Carica e indicizza";
}

// ── Invia domanda semantica ──
async function inviaDomanda() {
  const ta = document.getElementById("inputDomanda");
  const testo = ta.value.trim();
  if (!testo || !pronto) return;

  aggiungiMessaggioUtente(testo);
  ta.value = "";
  autoResize(ta);

  const typing = aggiungiTyping();
  document.getElementById("sendBtn").disabled = true;
  setStatus("Cerco nel manuale...", "warn");

  try {
    const r = await fetch(`${SERVER}/domanda`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ domanda: testo })
    });
    const d = await r.json();
    typing.remove();

    if (d.errore) {
      aggiungiMessaggioAI("⚠️ " + d.errore);
      setStatus("Errore", "err");
    } else {
      aggiungiMessaggioAI(d.risposta);
      setStatus("✓ Risposta generata", "ok");
    }
  } catch {
    typing.remove();
    aggiungiMessaggioAI("⚠️ Errore di connessione al server.");
    setStatus("Errore", "err");
  }

  document.getElementById("sendBtn").disabled = false;
}

// ── Riassumi capitolo ──
async function riassumi() {
  if (!pronto) return setStatus("Carica prima un PDF", "warn");

  const da = parseInt(document.getElementById("paginaDa").value);
  const a = parseInt(document.getElementById("paginaA").value);

  if (isNaN(da) || isNaN(a) || da > a) {
    return setStatus("Intervallo pagine non valido", "err");
  }

  aggiungiMessaggioUtente(`Riassumi le pagine ${da}–${a}`);
  const typing = aggiungiTyping();
  setStatus("Genero il riassunto...", "warn");

  try {
    const r = await fetch(`${SERVER}/capitolo`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ da, a })
    });
    const d = await r.json();
    typing.remove();

    if (d.errore) {
      aggiungiMessaggioAI("⚠️ " + d.errore);
      setStatus("Errore", "err");
    } else {
      aggiungiMessaggioAI(d.risposta, `Pagine ${da}–${a} · ${d.pagine_usate} pag. · ${d.parole_inviate} parole inviate`);
      setStatus(`✓ Riassunto pagine ${da}–${a}`, "ok");
    }
  } catch {
    typing.remove();
    setStatus("Errore di connessione", "err");
  }
}

// ── UI helpers ──
function aggiungiMessaggioUtente(testo) {
  const el = document.createElement("div");
  el.className = "msg user";
  el.innerHTML = `
    <div class="avatar">Tu</div>
    <div class="bubble">${escapeHtml(testo)}</div>
  `;
  getMessages().appendChild(el);
  scrollBottom();
}

function aggiungiMessaggioAI(testo, meta = "") {
  const el = document.createElement("div");
  el.className = "msg ai";
  const formatted = formatText(testo);
  el.innerHTML = `
    <div class="avatar">AI</div>
    <div class="bubble">
      ${formatted}
      ${meta ? `<div class="meta">${meta}</div>` : ""}
    </div>
  `;
  getMessages().appendChild(el);
  scrollBottom();
}

function aggiungiTyping() {
  const el = document.createElement("div");
  el.className = "msg ai";
  el.innerHTML = `
    <div class="avatar">AI</div>
    <div class="bubble">
      <div class="typing">
        <span></span><span></span><span></span>
      </div>
    </div>
  `;
  getMessages().appendChild(el);
  scrollBottom();
  return el;
}

function aggiornaInfo(d) {
  document.getElementById("infoBox").innerHTML =
    `Pagine: <span class="val">${d.pagine || d.totale_pagine}</span><br>` +
    `Chunk: <span class="val">${d.chunk}</span><br>` +
    `Stato: <span class="val">✓ pronto</span>`;
}

function setStatus(msg, type = "") {
  const el = document.getElementById("statusBar");
  el.textContent = msg;
  el.className = type;
}

function getMessages() {
  return document.getElementById("messages");
}

function scrollBottom() {
  const m = getMessages();
  m.scrollTop = m.scrollHeight;
}

function handleKey(e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    inviaDomanda();
  }
}

function autoResize(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 120) + "px";
}

function escapeHtml(t) {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function formatText(t) {
  return t
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n• /g, "\n<li>")
    .replace(/\n- /g, "\n<li>")
    .replace(/\n/g, "<br>");
}
