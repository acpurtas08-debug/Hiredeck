# Demo-Drehbuch – Bewerbungscockpit

Für das Demo-Video bzw. die Live-Demo (Ziel: ca. 7 Minuten) und die 7-Folien-Präsentation.

---

## 1. Checkliste vorher (15 Minuten vor Aufnahme)

- [ ] `start.bat` doppelklicken → zwei Fenster (Backend, Frontend) + Browser öffnen sich.
- [ ] Im Projektordner prüfen: `.venv\Scripts\python.exe scripts\demo_check.py --llm` → muss **GO** melden.
- [ ] **Google Chrome** verwenden (Spracherkennung). Zoom 100 %, Lesezeichenleiste aus, private Tabs schliessen.
- [ ] Windows-Benachrichtigungen aus (Fokus-Assistent), Handy lautlos.
- [ ] Headset angeschlossen, im Chrome-Tab Mikrofon erlaubt (Schloss-Symbol → Mikrofon → Zulassen).
- [ ] Chrome-Erweiterung geladen und angepinnt (`chrome://extensions` → „Bewerbungscockpit“ aktiv).
- [ ] **Gmail-Login ist max. 7 Tage gültig** (Testmodus): in der Woche der Präsentation einmal „Mit Gmail verbinden“.
- [ ] Profil: **Zeitraum** eingetragen (sonst erwähnt das Anschreiben keine Verfügbarkeit).
- [ ] Interview-Simulator: ein **vorbereitetes Demo-Interview** (Status „Öffnen“) liegt in der Liste. Falls nicht: Demo-Stelle, Deutsch, Demo, Panel → „Interview vorbereiten“ (ca. 30 s).
- [ ] Optional: Bildschirmaufnahme mit Xbox Game Bar (Win + G) oder OBS, Ton vom Headset aufnehmen.

## 2. Ablauf (Szenen)

| # | Zeit | Bereich | Was du klickst | Was du sagst (Stichworte) |
|---|------|---------|----------------|---------------------------|
| 1 | 0:00–0:30 | Command Center | Startseite: KPIs zählen hoch, Top-Chancen, „Agenten-Aktivität“ (Live), Pipeline; „Jetzt scannen“ klicken → neue Einträge gleiten ein | Problem: Dutzende Portale, jede Bewerbung neu tippen, Interviews kaum übbar. Ziel: alles unter einem Dach, **0 € Kosten**, lokal. |
| 2 | 0:30–1:00 | Profil | Profil öffnen, Stationen + Ziele zeigen | CV-PDF → Gemini extrahiert strukturiertes Profil. Alles editierbar. Regeln: kein Satz zu Sprachen, Nachname „Purtas“. |
| 3 | 1:00–2:00 | Stellen-Radar | Tracker „M&A Praktikum Zürich“, Filter „Score ≥ 85“, eine Zeile aufklappen | 8 Portale (LinkedIn, StepStone, Arbeitsagentur, eFinancialCareers, Indeed, jobs.ch, jobup.ch, karriere.at) parallel in ~15 s, Dubletten auch portalübergreifend entfernt, **Match-Score mit Begründung**. Fachfremde Stellen landen bei 0. (Optional live: „Jetzt aktualisieren“ dauert 30–40 s → im Video schneiden.) |
| 4 | 2:00–3:15 | Bewerbung | „Bewerben“ bei einer Top-Stelle → Karte öffnen → „Unterlagen generieren“ (im Video schneiden) → Anschreiben, Lebenslauf, Fakten-Check, „Was der Agent angepasst hat“ → einen Satz ändern → „Freigeben“ → PDF öffnen | Schreib-Agent nutzt **nur Fakten aus dem Profil**. Zweiter Agent prüft jede Aussage. **Human-in-the-loop**: erst nach meiner Freigabe entstehen PDF/DOCX. |
| 5 | 3:15–4:00 | Autofill | Link „Ausfüllen am Demo-Formular testen“ → Erweiterungs-Symbol → „Bewerbungscockpit ausfüllen“ | Felder + PDFs werden eingetragen und **grün markiert**. Unklare Felder ordnet Gemini zu. Einwilligung, Anrede, Startdatum bleiben leer. **Absenden klicke ich selbst** – die Erweiterung kann das gar nicht. |
| 6 | 4:00–4:30 | Gmail | Bewerbungen → Gmail-Leiste → „Jetzt synchronisieren“ → Mails aufklappen | Read-only. Gemini klassifiziert (Absage, Einladung, Test …) und setzt den Status im Kanban. Bewerbungen von vor dem Cockpit wurden übernommen (KPMG-Interview, Absagen). |
| 7 | 4:30–7:00 | Interview | Interview-Simulator → vorbereitetes Interview → Briefing kurz zeigen → „Interview-Raum betreten“ → „Automatisch“ → Start → 3–4 Antworten → „Beenden“ → Bericht | 4 Agenten: Recherche (Websuche mit Quellen), Planung (2 fiktive Interviewer, 7 Phasen), Interviewer (live, hakt nach), Bewertung (Note, Fehler, bessere Formulierungen). |

### Vorschlag für die Interview-Szene (zeigt Nachhaken + Bewertung)

1. Begrüssung: „Danke, ich habe gut hergefunden.“
2. Nach der Firmenvorstellung: „Ja, das ist klar, danke.“
3. Selbstvorstellung: eine **gute**, strukturierte Antwort (HSG, Transaction Partner, Storabble, Motivation für Boutique/KMU-Fokus).
4. Lebenslauffrage: bewusst **vage** antworten („Ich habe halt bei Bewertungen geholfen.“) → der Interviewer **hakt nach**.
5. Fachfrage: eine kleine Ungenauigkeit einbauen (z. B. „Nettoverschuldung zum Enterprise Value addieren“) → Interviewer verrät nichts, der **Bericht findet den Fehler**.
6. „Beenden“ → Bericht: Note, Fachfehler mit Korrektur, bessere Formulierung, 3 Hausaufgaben, PDF-Export.

## 3. Plan B (wenn etwas hakt)

| Problem | Lösung |
|---------|--------|
| Gemini langsam/überlastet | Läuft automatisch aufs Ausweichmodell um. Im Video Wartezeit schneiden. |
| Radar-Suche blockiert (LinkedIn 429) | Vorhandene Ergebnisse zeigen, nicht live aktualisieren. |
| Websuche liefert 0 Treffer | Vorbereitetes Interview verwenden (Recherche ist gespeichert). |
| Mikrofon erkennt nichts | Im Raum auf „Nur Text“ wechseln bzw. ins Textfeld tippen (geht jederzeit). |
| Gmail „nicht verbunden“ | „Mit Gmail verbinden“ → Link öffnen → erlauben (1 Minute). |
| Erweiterung füllt nichts | Seite neu laden, Bewerbung im Popup prüfen (muss „freigegeben“ sein), Backend läuft? |
| Seite hängt | Beide Fenster schliessen, `start.bat` neu starten. |

## 4. Folien (7)

1. **Problem & Ziel** – Bewerbungsprozess im Finance-Bereich: viele Portale, repetitive Unterlagen, Interviews schwer zu üben. Ziel: ein KI-Cockpit, lokal, 0 €.
2. **Architektur** – React-Frontend, FastAPI-Backend, SQLite, Chrome-Erweiterung, Gmail API; **9 Agenten** mit eigenen Prompts (`backend/prompts/`): CV-Parser, Matcher, Writer, Fakten-Checker, Recherche, Planer, Interviewer, Bewerter, Mail-Klassifizierer. Gemini (Free Tier) mit Drosselung, Retry, Cache, Ausweichmodell.
3. **Stellen-Radar** – Portale → Dedup → Match-Score mit Begründung (Screenshot Tabelle + aufgeklappte Begründung).
4. **Bewerbung mit Human-in-the-loop** – Writer + Fakten-Check + Freigabe + Autofill ohne Absenden (Screenshot Fakten-Check + grün markiertes Formular).
5. **Interview-Simulator** – 4 Agenten, Sprache, Avatar, Bericht (Screenshot Raum + Bericht).
6. **Kritische Reflexion** (Kursthema) – siehe unten.
7. **Fazit & Learnings** – Was funktioniert, was nicht, was ich nächstes Mal anders machen würde.

### Material für Folie 6 (echte Beobachtungen aus der Entwicklung)

- **Halluzination erwischt:** Der Schreib-Agent behauptete „available from July 2027 for 6 months“ – das Datum stammte aus der Anzeige, nicht von mir. Der Fakten-Check (zunächst auf dem schwächeren Modell) hat es übersehen; erst mit dem stärkeren Modell wurde es als „hoch“ markiert. → Zweiter Agent hilft, ersetzt aber nicht das eigene Lesen.
- **LLMs halten sich nicht an Anweisungen:** „Lebenslauf auf Englisch, keine Dopplungen“ stand im Prompt und wurde ignoriert → Absicherung im Code (Sprachprüfung, Dedup). Lehre: kritische Regeln deterministisch prüfen.
- **Agent verzählt sich:** Der Interviewer sprang jede Runde eine Phase weiter (0- vs. 1-basierte Nummerierung im Prompt). Lösung: Zustand verwaltet der Code, das Modell entscheidet nur „nächste Phase ja/nein“.
- **Interviewer verriet Fehler** („Sie haben das Vorzeichen gedreht“) → Prompt verschärft; Bewertung erst im Bericht.
- **0 €-Vorgabe hat Folgen:** Free-Tier-Modell zeitweise überlastet (bis 235 s) → Timeout + Ausweichmodell. 3D-Avatar mit Lippensynchronität bräuchte bezahlte TTS → 2D-Avatar. Websuche (DuckDuckGo) drosselt → Retry + Wiederverwendung.
- **Verantwortung & Datenschutz:** Kein automatisches Absenden (bewusste Designentscheidung). Gmail nur lesend, OAuth im Testmodus, nur eigenes Konto. Alle Daten lokal (`data/`, nicht im Repo). Keys nie im Chat.
- **Grenzen:** Scraping hängt von Portalen ab (LinkedIn-Limits); Match-Scores sind Einschätzungen, keine Wahrheit; Spracherkennung braucht Chrome + Internet.

## 5. Screenshots für die Folien

Am besten bei 1440 px Fensterbreite:
- Stellen-Radar mit Filter „Score ≥ 85“ und einer aufgeklappten Begründung
- Bewerbung: Anschreiben-Editor + Fakten-Check + „Was der Agent angepasst hat“
- Lebenslauf-PDF (aus „Freigabe“ öffnen)
- Demo-Formular nach dem Ausfüllen (grüne Felder + Hinweis unten rechts)
- Kanban mit Gmail-Leiste
- Interview: Briefing-Seite, Raum mit zwei Avataren und Untertitel, Bericht oben (Note + Kriterien)
