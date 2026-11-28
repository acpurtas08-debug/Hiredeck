// Popup: holt freigegebene Bewerbungen vom lokalen Backend und startet das Ausfüllen im aktiven Tab.
const API = "http://127.0.0.1:8000"; // Backend lauscht nur auf IPv4
const $ = (id) => document.getElementById(id);
let apps = [];

function setStatus(text, err = false) {
  $("status").textContent = text;
  $("status").className = `status${err ? " err" : ""}`;
}

function setResult(text, ok) {
  $("result").textContent = text;
  $("result").className = `result ${ok ? "ok" : "err"}`;
}

const norm = (s) => (s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function toBase64(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function init() {
  try {
    const res = await fetch(`${API}/api/applications`);
    if (!res.ok) throw new Error();
    apps = (await res.json()).filter((a) => a.approved);
  } catch {
    setStatus("Backend nicht erreichbar. Läuft start.bat?", true);
    return;
  }
  if (!apps.length) {
    setStatus("Keine freigegebene Bewerbung. Erst im Cockpit Unterlagen freigeben.", true);
    return;
  }
  setStatus(`${apps.length} freigegebene Bewerbung(en)`);
  const sel = $("app");
  sel.innerHTML = apps.map((a) => `<option value="${a.id}">${a.job?.company} – ${a.job?.title}</option>`).join("");
  sel.disabled = false;
  $("fill").disabled = false;

  // Passende Bewerbung zum aktuellen Tab vorschlagen (Firmenname in URL/Titel)
  const tab = await activeTab();
  const hay = norm(`${tab?.url} ${tab?.title}`);
  const hit = apps.find((a) => {
    const c = norm(a.job?.company).replace(/(ag|gmbh|sa|se|ltd|inc)$/, "");
    return c.length > 2 && hay.includes(c);
  });
  if (hit) {
    sel.value = String(hit.id);
    $("match").textContent = `✓ passt zur geöffneten Seite (${hit.job.company})`;
  }
}

async function fill() {
  $("fill").disabled = true;
  setResult("Lade Bewerbungspaket …", true);
  try {
    const id = $("app").value;
    const res = await fetch(`${API}/api/applications/${id}/autofill`);
    if (!res.ok) throw new Error((await res.json()).detail || "Paket nicht verfügbar");
    const pkg = await res.json();
    pkg.uploads = {};
    for (const k of ["cv_pdf", "letter_pdf"]) {
      if (pkg.files?.[k]) pkg.uploads[k] = { name: pkg.files[k].name, base64: await toBase64(`${API}/api/applications/${id}/files/${k}`) };
    }

    const tab = await activeTab();
    const target = { tabId: tab.id, allFrames: true };
    await chrome.scripting.executeScript({ target, files: ["fill.js"] });
    const runs = await chrome.scripting.executeScript({ target, func: (p) => window.__bcFill(p), args: [pkg] });

    let filled = 0;
    let files = 0;
    let ai = 0;
    for (const r of runs) {
      const out = r.result;
      if (!out) continue;
      filled += out.filled;
      files += out.files;
      // Unklare Felder: KI-Zuordnung über das Backend (Fallback zur Heuristik)
      if (out.unmapped?.length) {
        try {
          const m = await fetch(`${API}/api/autofill/map`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fields: out.unmapped }),
          });
          const mapping = (await m.json()).mapping || {};
          const [done] = await chrome.scripting.executeScript({
            target: { tabId: tab.id, frameIds: [r.frameId] },
            func: (mp, p) => window.__bcFillMapped(mp, p),
            args: [mapping, pkg],
          });
          ai += done?.result || 0;
        } catch {
          /* KI-Zuordnung optional */
        }
      }
    }
    const total = filled + ai;
    const demo = pkg.demo_mode ? "\n⚠ Demo-Modus aktiv: Telefon, Adresse und E-Mail sind Platzhalter – für echte Bewerbungen im Profil ausschalten!" : "";
    const msg = `${total} Feld(er) ausgefüllt${ai ? ` (davon ${ai} per KI zugeordnet)` : ""}, ${files} Datei(en) hochgeladen.\nBitte alles prüfen – Absenden klickst du selbst.${demo}`;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: (t) => window.__bcToast?.(t), args: [msg] });
    // Rückmeldung ans Cockpit: erscheint im Agenten-Feed und im Verlauf der Bewerbung
    fetch(`${API}/api/applications/${id}/autofill-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filled: total, ai, files, url: tab.url || "", title: tab.title || "" }),
    }).catch(() => {});
    setResult(total || files ? msg : "Keine passenden Felder gefunden. Ist das Formular schon sichtbar?", Boolean(total || files));
  } catch (e) {
    setResult(`Fehler: ${e.message}`, false);
  } finally {
    $("fill").disabled = false;
  }
}

$("fill").addEventListener("click", fill);
init();
