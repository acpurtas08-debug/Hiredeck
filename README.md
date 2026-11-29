# Bewerbungscockpit

KI-Agent für die Jobsuche: Stellen-Radar über mehrere Portale, angepasste Bewerbungsunterlagen mit Freigabe, Autofill per Browser-Erweiterung, Status-Tracking über Gmail und ein Multi-Agenten-Interview-Simulator mit sprechendem Avatar.

Kursprojekt „Experimenting with AI Tools“, Universität St. Gallen, HS26.

Projektbeschreibung und Architektur: siehe `CLAUDE.md`.

## Setup (Windows)

Voraussetzungen: Python 3.11+, Node 18+, Git, Google Chrome.

1. **Gemini-Key holen:** Google AI Studio → „Get API key“ (kostenlos, ohne Kreditkarte). Dort auch den Namen des aktuellen Flash-Modells ablesen.
2. **`.env` füllen:** `.env.example` nach `.env` kopieren und `GEMINI_API_KEY`, `GEMINI_MODEL` (und optional `GEMINI_FALLBACK_MODEL`, ein schnelles Lite-Modell) eintragen. Lebenslauf als `data/cv.pdf` ablegen.
3. **Installieren + starten:** `start.bat` doppelklicken. Beim ersten Start werden Python- und Node-Pakete installiert. Danach http://localhost:3000 öffnen (API-Doku: http://localhost:8000/docs).
4. **Chrome-Erweiterung laden:** `chrome://extensions` → oben rechts „Entwicklermodus“ an → „Entpackte Erweiterung laden“ → Ordner `extension/` wählen → Puzzle-Symbol → Bewerbungscockpit anpinnen.
5. **Gmail verbinden (optional):** einmalig OAuth-Datei anlegen, siehe unten. Dann unter „Bewerbungen“ → „Mit Gmail verbinden“.

Interview-Simulator in **Google Chrome** nutzen (Spracherkennung + Sprachausgabe über die Web Speech API). Mikrofon erlauben, Headset empfohlen. Ohne Mikrofon geht der Modus „Nur Text“.

Im Interview-Raum (Zahnrad oben rechts): Sprechtempo, Sprechpause bis „Antwort fertig“ (Standard 800 ms), Unterbrechen durch Sprechen (nur mit Headset) und Debug-Anzeige der Latenz. Begrüssung und Firmenvorstellung werden schon bei der Vorbereitung erzeugt; danach streamt Gemini satzweise, und der Interviewer reagiert sofort mit einer kurzen Bestätigung.

## 3D-Interview-Raum

Meetingraum (React Three Fiber, prozedural: Skyline, Glastisch, Licht, Bloom, Tiefenschärfe) mit 3D-Avataren über [TalkingHead](https://github.com/met4citizen/TalkingHead) (MIT). Lip-Sync zur kostenlosen Chrome-Sprachausgabe (speechSynthesis). Unter Zahnrad → „3D-Raum mit Avataren“ abschaltbar (dann 2D-Avatar), ebenso das Webcam-Bild-im-Bild.

Avatar-Quellen (Beispiel-Avatare aus dem TalkingHead-Repo, `frontend/public/avatars/`):
- `brunette.glb` – erstellt mit Ready Player Me, Lizenz [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) (nur nicht-kommerziell)
- `avatarsdk.glb` – erstellt mit Avatar SDK / MetaPerson, nur nicht-kommerzielle Nutzung

Beide nur für dieses nicht-kommerzielle Uni-Projekt verwenden.

**Englische Interviews:** neuronale Kokoro-Stimme über [HeadTTS](https://github.com/met4citizen/HeadTTS) (MIT, Dateien in `frontend/public/headtts/`) mit exaktem Lip-Sync. Läuft komplett im Browser (WebGPU, sonst WASM). Beim ersten Mal lädt der Browser das Modell (ca. 300 MB von HuggingFace, Bibliothek vom jsDelivr-CDN), danach aus dem Cache. Es werden nur Modelldateien geladen, kein Gesprächstext verlässt den Rechner. Kurze Bestätigungen und Begrüssung/Firmenvorstellung werden vorab erzeugt. Ist die Stimme auf dem Rechner zu langsam (zweimal über 4 s), schaltet der Raum automatisch auf die Chrome-Stimme um. Abschaltbar unter Zahnrad → „Englisch: Kokoro-Stimme“.

## Interview-Vorbereitung

Sidebar → „Interview-Vorbereitung“ (oder „Vorbereiten“ im Stellen-Radar bzw. „Interview vorbereiten“ in der Bewerbung): Recherche-, Briefing-, Faktencheck-, Fragen- und Story-Agent arbeiten live sichtbar. Jede Firmenaussage trägt eine Quelle (Link + Datum); was nicht belegt ist, wird entfernt bzw. als „Nicht gefunden – im Interview nachfragen“ markiert. Fortschritt steigt mit abgehakten Fragen, Lernkarten, Geschichten und Checkliste. Export als PDF.

## Vor der Demo

- Funktionstest aller Bereiche (Go/No-Go, ca. 30 s): `.venv\Scripts\python.exe scripts\demo_check.py --llm`
- Ablauf, Plan B und Folienmaterial: [`docs/demo-drehbuch.md`](docs/demo-drehbuch.md)

## Chrome-Erweiterung

1. Im Cockpit Unterlagen generieren, prüfen und **freigeben**.
2. Die offizielle Bewerbungsseite öffnen (zum Üben: http://localhost:8000/demo/bewerbungsformular).
3. Erweiterungs-Symbol klicken → Bewerbung wählen (passende wird automatisch vorgeschlagen) → **„Bewerbungscockpit ausfüllen“**.
4. Name, Kontakt, Adresse, LinkedIn, Motivationstext und die PDFs (Lebenslauf, Anschreiben) werden eingetragen und **grün markiert**. Unklare Felder ordnet Gemini zu; Anrede, Eintrittsdatum, Einwilligungen u. Ä. bleiben bewusst leer.
5. Alles prüfen – **auf „Absenden“ klickst du selbst.** Die Erweiterung schickt nie etwas ab.

Hinweis: Die Erweiterung braucht nur Zugriff auf den aktiven Tab (nach Klick) und auf `localhost:8000`. Das Backend muss laufen.

Sichtbar im Cockpit: Nach jedem Ausfüllen meldet die Erweiterung zurück, was sie eingetragen hat – im Agenten-Feed („Autofill“), im Verlauf der Bewerbung, auf der Kanban-Karte („ausgefüllt“) und in der Sidebar („Erweiterung · vor X Min.“). Nach einem Update der Erweiterung in `chrome://extensions` einmal auf „Neu laden“ klicken.

**Demo-Modus** (Profil → Schalter): ersetzt Telefon, Adresse und E-Mail in der App, in neu erzeugten PDFs und beim Ausfüllen durch Platzhalter – für Präsentation und Video. Für echte Bewerbungen ausschalten.

## Gmail einrichten (einmalig, kostenlos)

Die App liest Mails nur (Scope `gmail.readonly`), klassifiziert sie lokal mit Gemini und aktualisiert den Status im Kanban (Eingangsbestätigung → Abgeschickt, Einladung/Online-Test → Interview, Absage, Angebot). Mail-Inhalte bleiben in `data/app.db`.

1. https://console.cloud.google.com → oben „Projekt auswählen“ → **Neues Projekt** „Bewerbungscockpit“ (keine Abrechnung nötig).
2. **APIs & Dienste → Bibliothek** → „Gmail API“ → **Aktivieren**.
3. **Google Auth Platform / OAuth-Zustimmungsbildschirm** → Erste Schritte: App-Name „Bewerbungscockpit“, deine E-Mail als Support-Adresse, Zielgruppe **Extern** → Erstellen.
4. **Zielgruppe → Testnutzer** → die Gmail-Adresse hinzufügen, an die deine Bewerbungsantworten gehen.
5. **Clients → Client erstellen** → Anwendungstyp **Desktop-App** → Erstellen → **JSON herunterladen** → als `data/credentials.json` speichern.
6. Im Cockpit unter „Bewerbungen“ **„Mit Gmail verbinden“** → im Browser das Konto wählen. Warnung „Google hat diese App nicht überprüft“ → „Weiter“ (es ist deine eigene App) → Lesezugriff erlauben.
7. **„Jetzt synchronisieren“** prüft die Mails der letzten 60 Tage.

Im Testmodus läuft die Anmeldung nach 7 Tagen ab – dann einfach erneut verbinden.

## Struktur

```
backend/    FastAPI, SQLite (data/app.db), Gemini-Client (llm.py)
  agents/   cv_parser, matcher, writer, research, planner, interviewer, evaluator, mail_classifier
  prompts/  System-Prompts aller Agenten als Markdown
  sources/  Jobportale: LinkedIn, Indeed, Glassdoor (JobSpy), StepStone, Arbeitsagentur,
            eFinancialCareers, jobs.ch, jobup.ch, karriere.at
frontend/   Vite + React + Tailwind
extension/  Chrome-Erweiterung (Manifest V3)
data/       persönliche Daten, Token, Datenbank – nicht im Repo
```
