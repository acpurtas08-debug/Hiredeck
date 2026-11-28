# Bewerbungscockpit

KI-Agent für die Jobsuche: Stellen-Radar über mehrere Portale, angepasste Bewerbungsunterlagen mit Freigabe, Autofill per Browser-Erweiterung, Status-Tracking über Gmail und ein Multi-Agenten-Interview-Simulator mit 3D-Avatar.

Kursprojekt „Experimenting with AI Tools“, Universität St. Gallen, HS26.

Projektbeschreibung und Architektur: siehe `CLAUDE.md`.

## Setup (Windows)

Voraussetzungen: Python 3.11+, Node 18+, Git.

1. **Gemini-Key holen:** Google AI Studio → „Get API key“ (kostenlos, ohne Kreditkarte). Dort auch den Namen des aktuellen Flash-Modells ablesen.
2. **`.env` füllen:** `.env.example` nach `.env` kopieren und `GEMINI_API_KEY` und `GEMINI_MODEL` eintragen. Lebenslauf als `data/cv.pdf` ablegen.
3. **Installieren + starten:** `start.bat` doppelklicken. Beim ersten Start werden Python- und Node-Pakete installiert.
4. **Öffnen:** http://localhost:3000 (API-Doku: http://localhost:8000/docs). Unten links in der Sidebar zeigt die App, ob Backend und Gemini verbunden sind.
5. **Interview-Simulator:** in **Google Chrome** öffnen (Spracherkennung + Sprachausgabe über die Web Speech API). Mikrofon erlauben, Headset empfohlen. Ohne Mikrofon geht der Modus „Nur Text“.
6. **Chrome-Erweiterung laden:** folgt in Schritt 5 (`chrome://extensions` → Entwicklermodus → „Entpackte Erweiterung laden“ → Ordner `extension/`).

## Struktur

```
backend/    FastAPI, SQLite (data/app.db), Gemini-Client (llm.py), agents/, prompts/
frontend/   Vite + React + Tailwind, Sidebar mit 4 Bereichen
data/       persönliche Daten, nicht im Repo
```
