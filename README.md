<div align="center">

# HireDeck

**Dein KI-Co-Pilot für die Jobsuche in Finance & Consulting – vom Stellen-Scan bis zum simulierten Interview.**

*AI job search co-pilot: one scan across 9 portals, tailored and fact-checked applications, browser autofill, and a live multi-agent interview simulation with 3D interviewers.*

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-Free_Tier-8E75B2?logo=googlegemini&logoColor=white)
![Kosten](https://img.shields.io/badge/Kosten-0_%E2%82%AC-16a34a)
![Lokal](https://img.shields.io/badge/l%C3%A4uft-lokal-4F46E5)

Kursprojekt „Experimenting with AI Tools“ · Universität St. Gallen (HSG) · HS26

![Command Center](docs/screenshots/command-center.png)

</div>

## Worum es geht

Wer sich auf Praktika in M&A, Investment Banking, Private Equity oder Strategy Consulting im DACH-Raum bewirbt, durchsucht ein Dutzend Portale, schreibt jedes Anschreiben neu, tippt dieselben Daten in jedes Formular und bereitet sich auf jedes Interview einzeln vor. **HireDeck** bündelt das in einer lokalen App, in der mehrere spezialisierte KI-Agenten zusammenarbeiten – und der Mensch die Kontrolle behält: **Die App füllt aus, abschicken tust du selbst.**

- **0 € Kosten** – Gemini Free Tier, Open-Source-Bibliotheken, Browser-APIs
- **Läuft lokal** – persönliche Daten bleiben in `data/` auf dem eigenen Rechner
- **Nur echte Schritte** – jede Agenten-Aktion ist live sichtbar, jede Quelle wurde wirklich abgerufen

## Funktionen

### 🛰️ Command Center & Agent Run
Startseite mit Kennzahlen, Top-Chancen und Live-Feed aller Agenten (Server-Sent Events). Jeder längere Ablauf zeigt eine 3D-„Agent-Orb“ und die echten Arbeitsschritte – Websuchen, gelesene Seiten als Quellen-Chips, Gemini-Aufrufe, Portal-Scans. Ein Agenten-Netzwerk zeigt, welcher Agent gerade arbeitet und an wen er übergibt.

![Agent Run](docs/screenshots/agent-run.png)

### 📡 Stellen-Radar
Ein Scan über **9 Portale** – LinkedIn, Indeed, Glassdoor, StepStone, Arbeitsagentur, eFinancialCareers, jobs.ch, jobup.ch, karriere.at – parallel abgefragt, portalübergreifend dedupliziert und per Gemini mit einem **Match-Score 0–100** (inkl. Teil-Scores und Begründung) gegen das eigene Profil bewertet. Ansicht als Karten, Tabelle oder Karte.

![Stellen-Radar](docs/screenshots/stellen-radar.png)

### ✍️ Bewerbungen mit Faktencheck & Pipeline
Ein Klick auf „Bewerben“ erzeugt **Anschreiben und Lebenslauf**, zugeschnitten auf die Stelle – ausschliesslich aus Inhalten des eigenen Profils. Ein zweiter Agent prüft jede Aussage gegen das Profil; Schlüsselwörter der Anzeige werden markiert. Nach der **Freigabe** stehen PDF und DOCX bereit. Ein Kanban-Board führt durch *Entdeckt → In Vorbereitung → Freigegeben → Abgeschickt → Interview → Angebot / Absage*; der **Gmail-Sync** (read-only) erkennt Eingangsbestätigungen, Einladungen und Absagen und aktualisiert den Status automatisch.

### 🧩 Autofill per Chrome-Erweiterung
Auf der offiziellen Bewerbungsseite füllt die Erweiterung Kontaktdaten, Motivationstext und beide PDFs ein und markiert die Felder grün. Unklare Felder ordnet Gemini zu. **Auf „Absenden“ klickst du selbst** – die Erweiterung schickt nie etwas ab.

![Autofill](docs/screenshots/autofill.png)

### 🎓 Interview-Vorbereitung
Pro Stelle recherchieren die Agenten live im Web und lesen die wichtigsten Seiten. Ergebnis: Firmen-Briefing, aktuelle News & Deals, Abteilung & Rolle, die **Top-15-Fragen mit Antwortskizzen aus dem eigenen Lebenslauf** (inkl. „Üben“ per Mikrofon mit Sofort-Feedback) und eine STAR-Story-Bank. **Jede Firmenaussage trägt eine Quelle**; ein Faktencheck-Agent entfernt Unbelegtes und gleichnamige Fremdfirmen – was fehlt, steht als „Nicht gefunden – im Interview nachfragen“ da.

![Interview-Vorbereitung](docs/screenshots/interview-vorbereitung.png)

### 🎙️ Live-Interview-Simulation
Ein 3D-Meetingraum mit **zwei KI-Interviewern** (HR + VP aus dem Fachbereich) führt ein echtes Gespräch über 7 Phasen – per Sprache oder Text, auf Deutsch oder Englisch. Die Interviewer reagieren sofort (≈ 0,5 s), haken nach, nicken, machen Notizen und schauen zum Sprechenden. Dahinter arbeiten vier Agenten: **Recherche → Planung → Interviewer → Bewertung**.

![Interview-Raum](docs/screenshots/interview-raum.png)

### 📊 Bericht
Nach dem Gespräch: Gesamtnote (Schweizer Skala), Radar-Diagramm über Struktur, Inhalt, Fachwissen, Überzeugung und Kürze, Zeitachse mit farbig markierten Antworten, Noten pro Phase, Stärken, Schwächen, bessere Formulierungen und Top-3-Hausaufgaben – als Seite und PDF.

![Interview-Bericht](docs/screenshots/interview-bericht.png)

## So arbeiten die Agenten zusammen

| Agent | Aufgabe |
|---|---|
| **CV-Parser** | liest den Lebenslauf (PDF) und baut ein strukturiertes Profil |
| **Radar + Matcher** | durchsucht die Portale, dedupliziert, bewertet jede Stelle gegen das Profil |
| **Schreiber + Faktencheck** | erstellt Anschreiben/Lebenslauf und prüft jede Aussage gegen das Profil |
| **Recherche** | Websuche (DuckDuckGo) + Seiten lesen, Briefing mit Quellen |
| **Coach** | Top-Fragen mit Antwortskizzen und STAR-Geschichten aus dem Lebenslauf |
| **Planer** | entwirft Interviewer und einen 7-Phasen-Interviewplan |
| **Interviewer** | führt das Gespräch live, gestreamt Satz für Satz |
| **Bewerter** | bewertet still jede Antwort und schreibt den Bericht |
| **Gmail-Sync** | klassifiziert Antworten von Unternehmen und aktualisiert den Status |

Alle System-Prompts liegen als Markdown in [`backend/prompts/`](backend/prompts).

## Tech-Stack

| Bereich | Technik |
|---|---|
| Backend | Python, FastAPI, SQLite/SQLModel, Server-Sent Events |
| KI | Google Gemini (Free Tier) mit Streaming, Retry, Drosselung, Cache und automatischem Modell-Fallback |
| Frontend | React 19, Vite, Tailwind v4, Motion, Recharts, Leaflet |
| 3D | React Three Fiber, @react-three/postprocessing, [TalkingHead](https://github.com/met4citizen/TalkingHead) |
| Sprache | Web Speech API (Erkennung + Ausgabe), [HeadTTS](https://github.com/met4citizen/HeadTTS)/Kokoro für Englisch |
| Jobs & Web | python-jobspy, eigene Portal-Module, ddgs (DuckDuckGo) |
| Integrationen | Gmail API (read-only), Chrome-Erweiterung (Manifest V3) |
| Dokumente | python-docx, fpdf2 |
| Video | Remotion + Playwright (Werbespot aus echten App-Aufnahmen, [`video/`](video)) |

## Setup (Windows)

Voraussetzungen: Python 3.11+, Node 18+, Git, Google Chrome.

1. **Gemini-Key holen:** Google AI Studio → „Get API key“ (kostenlos, ohne Kreditkarte). Dort auch den Namen des aktuellen Flash-Modells ablesen.
2. **`.env` füllen:** `.env.example` nach `.env` kopieren und `GEMINI_API_KEY`, `GEMINI_MODEL` (und optional `GEMINI_FALLBACK_MODEL`, ein schnelles Lite-Modell) eintragen. Lebenslauf als `data/cv.pdf` ablegen.
3. **Installieren + starten:** `start.bat` doppelklicken. Beim ersten Start werden Python- und Node-Pakete installiert. Danach http://localhost:3000 öffnen (API-Doku: http://localhost:8000/docs).
4. **Chrome-Erweiterung laden:** `chrome://extensions` → „Entwicklermodus“ an → „Entpackte Erweiterung laden“ → Ordner `extension/` wählen → Puzzle-Symbol → HireDeck anpinnen.
5. **Gmail verbinden (optional):** einmalig OAuth-Datei anlegen (siehe unten), dann unter „Bewerbungen“ → „Mit Gmail verbinden“.

Vor einer Demo: `.venv\Scripts\python.exe scripts\demo_check.py --llm` (Go/No-Go aller Bereiche in ca. 30 s). Ablauf und Plan B: [`docs/demo-drehbuch.md`](docs/demo-drehbuch.md).

<details>
<summary><b>Interview-Simulator: Hinweise & Einstellungen</b></summary>

- In **Google Chrome** nutzen (Spracherkennung + Sprachausgabe über die Web Speech API). Mikrofon erlauben, Headset empfohlen. Ohne Mikrofon geht „Nur Text“.
- Zahnrad im Raum: Sprechtempo, Sprechpause bis „Antwort fertig“ (Standard 800 ms), Unterbrechen durch Sprechen (nur mit Headset), 3D-Raum an/aus, Webcam-Bild-im-Bild, Debug-Anzeige der Latenz.
- Begrüssung und Firmenvorstellung werden bei der Vorbereitung vorab erzeugt; danach streamt Gemini satzweise, und der Interviewer reagiert sofort mit einer kurzen Bestätigung.
- **Englische Interviews:** neuronale Kokoro-Stimme über HeadTTS mit exaktem Lip-Sync, komplett im Browser (WebGPU, sonst WASM). Beim ersten Mal lädt der Browser das Modell (ca. 300 MB von HuggingFace, Bibliothek vom jsDelivr-CDN), danach aus dem Cache; kein Gesprächstext verlässt den Rechner. Ist die Stimme zu langsam, schaltet der Raum automatisch auf die Chrome-Stimme um.
</details>

<details>
<summary><b>Chrome-Erweiterung: Ablauf</b></summary>

1. In HireDeck Unterlagen generieren, prüfen und **freigeben**.
2. Die offizielle Bewerbungsseite öffnen (zum Üben: http://localhost:8000/demo/bewerbungsformular).
3. Erweiterungs-Symbol → Bewerbung wählen (passende wird vorgeschlagen) → **„Mit HireDeck ausfüllen“**.
4. Name, Kontakt, Adresse, LinkedIn, Motivationstext und die PDFs werden eingetragen und **grün markiert**. Anrede, Eintrittsdatum, Einwilligungen u. Ä. bleiben bewusst leer.
5. Alles prüfen – **auf „Absenden“ klickst du selbst.**

Die Erweiterung braucht nur Zugriff auf den aktiven Tab (nach Klick) und auf `localhost:8000`. Nach jedem Ausfüllen meldet sie zurück, was sie eingetragen hat – sichtbar im Agenten-Feed, im Verlauf der Bewerbung und auf der Kanban-Karte.

**Demo-Modus** (Profil → Schalter): ersetzt Telefon, Adresse und E-Mail in der App, in neu erzeugten PDFs und beim Ausfüllen durch Platzhalter – für Präsentation und Video.
</details>

<details>
<summary><b>Gmail einrichten (einmalig, kostenlos)</b></summary>

Die App liest Mails nur (Scope `gmail.readonly`), klassifiziert sie lokal mit Gemini und aktualisiert den Status im Kanban. Mail-Inhalte bleiben in `data/app.db`.

1. https://console.cloud.google.com → **Neues Projekt** (keine Abrechnung nötig).
2. **APIs & Dienste → Bibliothek** → „Gmail API“ → **Aktivieren**.
3. **Google Auth Platform / OAuth-Zustimmungsbildschirm** → App-Name, eigene E-Mail als Support-Adresse, Zielgruppe **Extern**.
4. **Zielgruppe → Testnutzer** → die Gmail-Adresse hinzufügen, an die Bewerbungsantworten gehen.
5. **Clients → Client erstellen** → **Desktop-App** → **JSON herunterladen** → als `data/credentials.json` speichern.
6. In HireDeck unter „Bewerbungen“ **„Mit Gmail verbinden“** → Konto wählen → Warnung „nicht überprüft“ → „Weiter“ (eigene App) → Lesezugriff erlauben.
7. **„Jetzt synchronisieren“** prüft die Mails der letzten 60 Tage.

Im Testmodus läuft die Anmeldung nach 7 Tagen ab – dann erneut verbinden.
</details>

## Projektstruktur

```
backend/     FastAPI, SQLite (data/app.db), Gemini-Client (llm.py), Live-Schritte (runs.py)
  agents/    cv_parser, matcher, writer, research, prep, planner, interviewer, evaluator, mail_classifier
  prompts/   System-Prompts aller Agenten als Markdown
  sources/   Jobportale: LinkedIn, Indeed, Glassdoor (JobSpy), StepStone, Arbeitsagentur,
             eFinancialCareers, jobs.ch, jobup.ch, karriere.at
frontend/    Vite + React + Tailwind, 3D-Raum (R3F + TalkingHead)
extension/   Chrome-Erweiterung (Manifest V3)
video/       Werbespot: Aufnahme-Skript (Playwright) + Schnitt (Remotion)
docs/        Demo-Drehbuch, Screenshots
data/        persönliche Daten, Token, Datenbank – nicht im Repo
```

## Verantwortung & Datenschutz

- **Human in the loop:** Unterlagen werden erst nach Freigabe verwendet, die Erweiterung klickt nie auf „Absenden“.
- **Nichts erfinden:** Anschreiben nutzen nur Profilinhalte, Firmenaussagen nur belegte Quellen – beides wird von einem eigenen Faktencheck-Agenten geprüft.
- **Daten bleiben lokal:** Lebenslauf, Datenbank, Mails und erzeugte Bewerbungen liegen in `data/` und werden nicht committet; API-Keys nur in `.env`.

## Credits

- 3D-Avatare & Lip-Sync: [TalkingHead](https://github.com/met4citizen/TalkingHead) (MIT). Beispiel-Avatare aus dem TalkingHead-Repo in `frontend/public/avatars/`: `brunette.glb` (Ready Player Me, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)) und `avatarsdk.glb` (Avatar SDK / MetaPerson, nur nicht-kommerziell) – ausschliesslich für dieses nicht-kommerzielle Uni-Projekt.
- Englische Stimme: [HeadTTS](https://github.com/met4citizen/HeadTTS) (MIT) mit dem Kokoro-Modell.
- Stellensuche: [python-jobspy](https://pypi.org/project/python-jobspy/); Websuche: [ddgs](https://pypi.org/project/ddgs/).
- Kartenkacheln: Esri World Light Gray Canvas, © Esri, HERE, Garmin, © OpenStreetMap-Mitwirkende.
