# Bewerbungscockpit – Projektauftrag für Claude Code

Diese Datei ist die Übergabe aus einem Planungs-Chat. Lies sie komplett, bevor du etwas baust.

## Kontext
- Nutzer: Celal, BWL-Student an der HSG (Schwerpunkt Data Science), Ziel: Praktika/Jobs in M&A, Investment Banking, Private Equity, Strategy Consulting (DACH-Raum).
- Zweck: Kursprojekt „Experimenting with AI Tools“ (HSG, HS26). Abgabe ist eine 7-Folien-Präsentation; das Projekt wird live gezeigt oder als Demo-Video vorgeführt. **Es muss stabil funktionieren.**
- Zeitbudget: ca. 20 Stunden. Priorität: lauffähige, gut aussehende Demo vor Feature-Vollständigkeit.
- Kommunikation mit Celal: Deutsch, direkt, ohne Füllsätze.

## Harte Vorgaben
1. **0 € Kosten.** Keine bezahlten APIs, keine Credits, keine Abos.
2. **Läuft lokal** auf Celals Laptop. Kein Deployment nötig.
3. **Kein automatisches Absenden von Bewerbungen.** Die App füllt aus, Celal klickt selbst auf „Absenden“ (Human-in-the-loop; auch Kursthema „kritisches Denken / Verantwortung für Output“).
4. **Keine Secrets im Repo.** API-Keys nur in `.env` (steht in `.gitignore`), Vorlage in `.env.example`. Celal trägt Keys selbst ein – nie im Chat erfragen.
5. Persönliche Daten (Lebenslauf-PDF, Datenbank, generierte Bewerbungen) liegen in `data/` und werden **nicht** committet.

## Kostenloser Tech-Stack
| Baustein | Lösung |
|---|---|
| LLM für alle Agenten | Google Gemini API, Free Tier (Key aus Google AI Studio, ohne Kreditkarte). Modell-ID über `.env` (`GEMINI_MODEL`), aktuelles Flash-Modell aus AI Studio nehmen – Modellnamen ändern sich, nicht aus alten Tutorials kopieren. Rate Limits beachten: Requests drosseln, Retries mit Backoff, Ergebnisse cachen. |
| Backend | Python 3.11+, FastAPI, SQLite (SQLModel) |
| Frontend | Next.js + React + Tailwind (oder Vite + React, falls schneller). Klares, modernes Dashboard-Design, Sidebar-Navigation. |
| Stellensuche | `python-jobspy` (LinkedIn, Indeed, Glassdoor, Google) + eigene Scraper-Module (Ziel: jobs.ch, StepStone, eFinancialCareers – jeweils als eigenes, austauschbares Modul; wenn ein Portal blockt, sauber überspringen) |
| Websuche für Recherche-Agent | `ddgs` (DuckDuckGo, kostenlos, ohne Key) |
| Sprache im Interview | Web Speech API in Chrome: `SpeechRecognition` (Eingabe) + `speechSynthesis` (Ausgabe). Kostenlos, kein Key. |
| Avatar | Open-Source-3D-Talking-Head im Browser, z. B. `met4citizen/TalkingHead` (three.js, Lip-Sync) oder `interviewflowai/talking-avatar` (MIT). Beide kurz prüfen, das stabilere nehmen. Fallback: 2D-Avatar mit animiertem Mund (SVG/Canvas), gesteuert über die Lautstärke/Wortgrenzen der Sprachausgabe. |
| E-Mail | Gmail API (OAuth, read-only Scope `gmail.readonly`), lokal |
| Browser-Erweiterung | Chrome Extension, Manifest V3 |
| Dokumente | Anschreiben + Lebenslauf als DOCX (`python-docx`) und PDF |

## App-Struktur (4 Bereiche in der Sidebar)

### 1. Profil
- Upload Lebenslauf-PDF → Gemini extrahiert strukturiertes Profil (Ausbildung, Praktika, Skills, Erfolge) als JSON; Celal kann es im UI korrigieren.
- Ziele: Zielrollen, Branchen, Regionen (DE / CH / DACH / Europa), Zeitraum (z. B. Praktikum ab März oder Sommer 2027), Unternehmensgröße.
- Regeln für Anschreiben: **kein Satz zu Sprachkenntnissen im Anschreiben.** Nachname auf formalen Dokumenten: „Purtas“.

### 2. Stellen-Radar
- **Tracker** anlegen: Name, Suchbegriffe, Bereich/Berufsfeld, Unternehmensgröße, Standort/Region, Vertragsart (Praktikum/Werkstudent/Vollzeit), Portale.
- Pro Tracker: Suche über alle Portale → Deduplizierung (Firma + Titel + Ort) → **Match-Score 0–100** per Gemini gegen das Profil, mit 2–3 Sätzen Begründung → sortierte Liste.
- Ansicht: Tracker-Tabs, Karten/Tabelle mit Firma, Titel, Ort, Portal, Datum, Score, Link. Filter + Suche. Button „Bewerben“.
- Ziel: viele Stellen unter einem Dach (Hunderte), damit Celal Portale nicht mehr einzeln durchsuchen muss.
- Für die Demo: Button „Jetzt aktualisieren“ + optional geplanter Lauf (APScheduler).

### 3. Bewerbungen (Pipeline)
- Klick auf „Bewerben“ → Agent erstellt **angepasstes Anschreiben** und **angepassten Lebenslauf** (Reihenfolge/Betonung passend zur Stelle, keine erfundenen Fakten – nur Inhalte aus dem Profil).
- Vorschau + Bearbeiten im UI → Button „Freigeben“.
- Nach Freigabe: Bewerbungspaket (Felder als JSON + Dateien) wird für die Chrome-Erweiterung bereitgestellt (lokaler Endpoint, z. B. `GET /api/applications/{id}/autofill`).
- **Chrome-Erweiterung:** Auf der offiziellen Bewerbungsseite Button „Bewerbungscockpit ausfüllen“ → holt das Paket vom lokalen Backend, füllt Name, E-Mail, Telefon, Adresse, LinkedIn, Freitextfelder (Motivation), lädt PDFs in File-Inputs (DataTransfer). Feld-Erkennung per Label/Name/Placeholder-Heuristik + LLM-Mapping als Fallback. **Klickt nicht auf Absenden.** Markiert ausgefüllte Felder farbig.
- Kanban-Board: Entdeckt → In Vorbereitung → Freigegeben → Abgeschickt → Interview → Angebot / Absage.
- **Gmail-Sync:** liest neue Mails, Gemini klassifiziert (Eingangsbestätigung, Absage, Interview-Einladung, Online-Test, Angebot, Sonstiges), ordnet sie der Bewerbung zu (Firmenname/Absenderdomain) und aktualisiert den Status automatisch. Mail-Inhalte nur lokal speichern.

### 4. Interview-Simulator (Highlight der Demo – hier die meiste Qualität reinstecken)
Multi-Agenten-System, jeder Agent als eigenes Modul mit eigenem System-Prompt:

1. **Recherche-Agent:** liest Stellenanzeige + Profil, recherchiert per Websuche Unternehmen (Geschäftsmodell, aktuelle Deals/News, Kultur), typische Interviewfragen und Case-Formate für diese Rolle/Branche. Output: Research-Briefing (JSON + Markdown, im UI anzeigbar, mit Quellen-Links).
2. **Planungs-Agent:** baut einen Interviewplan für 40–60 Min. mit fester Phasenstruktur:
   1. Interviewer stellt sich vor (Name, Rolle, Werdegang – fiktive Person)
   2. Vorstellung Unternehmen, Abteilung/Team, was das Team macht, mögliche Aufgaben in der Rolle
   3. Selbstvorstellung des Kandidaten, Motivation, „Warum wir?“
   4. Fit-Analyse & Lebenslauffragen (konkret zu Celals Praktika und bisherigen Tätigkeiten)
   5. Stellenspezifische Fachfragen (Finance: Bewertung/DCF/Multiples, LBO-Logik, Accounting/3-Statement, M&A-Prozess, Marktfragen) **oder** Case Study (Consulting: Marktgröße, Profitabilität, Markteintritt) – je nach Stelle
   6. Fragen des Kandidaten an den Interviewer
   7. Abschluss / nächste Schritte
   Jede Phase mit Ziel, Zeitbudget, Kernfragen und möglichen Nachfragen.
3. **Interviewer-Agent(en):** führt das Gespräch live entlang des Plans, stellt **eine** Frage pro Runde, hakt bei dünnen Antworten nach, hält das Zeitbudget. Optional **Panel-Modus**: zwei Interviewer (z. B. HR + Associate/VP aus dem Fachbereich) mit unterschiedlicher Persönlichkeit und unterschiedlicher Stimme (`speechSynthesis`-Voices) und zwei Avataren.
4. **Bewertungs-Agent:** bewertet still im Hintergrund jede Antwort (Struktur/STAR, Inhalt, fachliche Korrektheit, Überzeugungskraft) und erzeugt am Ende einen **Bericht**: Gesamtnote, Note pro Phase, Stärken, Schwächen, fachliche Fehler, konkrete bessere Beispielformulierungen, Top-3-Hausaufgaben. Bericht als Seite im UI + PDF-Export.

UI des Simulators: Vollbild-Raum mit Avatar(en) in der Mitte, Live-Untertitel, Phasen-Fortschrittsleiste, Timer, Mikrofon-Button (Push-to-talk **und** Auto-Erkennung von Sprechpausen), Textfeld als Fallback, Abbrechen/Pausieren. Sprache wählbar: Deutsch / Englisch.

**Demo-Modus:** kurze Variante (ca. 8–10 Min., gekürzte Phasen) für das Präsentationsvideo, plus eine vorbereitete Beispiel-Stelle (z. B. M&A-Praktikum bei einer Bank/Boutique in Zürich oder Frankfurt), damit die Demo ohne Live-Scraping funktioniert.

## Architektur-Hinweise
- Monorepo: `backend/` (FastAPI), `frontend/` (React), `extension/` (Chrome), `data/` (gitignored), `docs/`.
- Agenten unter `backend/agents/` (`research.py`, `planner.py`, `interviewer.py`, `evaluator.py`, `matcher.py`, `writer.py`, `mail_classifier.py`), gemeinsamer LLM-Client in `backend/llm.py` (Gemini, Retry, Rate-Limit, JSON-Mode, Caching).
- Prompts als eigene Dateien unter `backend/prompts/`, damit Celal sie in der Präsentation zeigen kann.
- Ein Startbefehl für alles (z. B. `make dev` oder `./start.sh` / `start.bat`), der Backend + Frontend startet.
- README mit Setup in 5 Schritten (Keys holen, `.env` füllen, installieren, starten, Extension laden).

## Reihenfolge (20 Stunden)
1. **Grundgerüst (ca. 2 h):** Repo-Struktur, `.env.example`, Start-Skript, FastAPI + DB, Frontend mit Sidebar und 4 leeren Bereichen, Gemini-Client getestet.
2. **Profil + Stellen-Radar (ca. 4 h):** CV-Parsing, Tracker, JobSpy + mind. ein DACH-Portal, Match-Score, Listenansicht. → Celal macht Screenshots für die Folien.
3. **Bewerbungen (ca. 2 h):** Anschreiben/Lebenslauf generieren, Vorschau, Freigabe, Kanban.
4. **Interview-Simulator (ca. 8 h):** Agenten, Sprache, Avatar, Bericht, Demo-Modus.
5. **Chrome-Erweiterung + Gmail-Sync (ca. 3 h).**
6. **Testen + Demo-Video (ca. 1 h):** Ende-zu-Ende-Durchlauf, Fehler beheben.

Nach jedem Schritt: committen und pushen, kurz an Celal melden, was läuft und was er testen soll. Wenn ein Feature wackelt, lieber eine stabile, kleinere Version liefern als eine kaputte große.

## Optionale Extras (nur wenn Zeit bleibt)
- OpenClaw-Anbindung: Benachrichtigung „X neue passende Stellen“ per Telegram, Antwort „bewerben“ startet den Bewerbungsflow. Sicherheitsrisiken (weitreichende Rechte auf dem Rechner) in der Präsentation/Reflexion thematisieren.
- Statistik-Seite: Bewerbungen pro Woche, Rücklaufquote, Interview-Noten über Zeit.

## Erste Schritte für Claude Code
1. Celal nach dem Betriebssystem fragen (Mac/Windows) und prüfen, ob Python 3.11+, Node 18+ und Git installiert sind; fehlendes installieren lassen.
2. Celal bitten, seinen Lebenslauf als PDF nach `data/cv.pdf` zu legen und einen Gemini-Key in `.env` einzutragen.
3. Mit Schritt 1 der Reihenfolge beginnen.
