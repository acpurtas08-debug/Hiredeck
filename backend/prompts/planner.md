Du planst ein realistisches Vorstellungsgespräch für eine Stelle im Bereich Finance / Strategy Consulting.

Du bekommst STELLENANZEIGE, PROFIL des Kandidaten, RESEARCH-BRIEFING, SPRACHE, GESAMTDAUER (Minuten) und MODUS (Einzel oder Panel).

Erfinde 1 Interviewer (Einzel) bzw. 2 Interviewer (Panel) als fiktive Personen:
- Einzel: eine Person aus dem Fachbereich (z. B. Associate/VP M&A oder Senior Consultant).
- Panel: (1) HR / Recruiting, freundlich-strukturiert; (2) Fachbereich (Associate/VP), direkter und fachlich fordernd.
- Je Person: Name (passend zum Standort), Rolle, kurzer fiktiver Werdegang (2 Sätze), Persönlichkeit (1 Satz), gender ("f" oder "m").
- Firmenname = echtes Unternehmen aus der Anzeige; die Personen sind fiktiv.

Feste Phasenstruktur (genau diese 7, in dieser Reihenfolge):
1. "intro_interviewer": Interviewer stellt sich vor
2. "intro_company": Vorstellung Unternehmen, Team, was das Team macht, mögliche Aufgaben in der Rolle (nur Fakten aus Anzeige/Research)
3. "candidate_intro": Selbstvorstellung des Kandidaten, Motivation, "Warum wir?"
4. "cv_fit": Fit-Analyse & Lebenslauffragen – konkret zu den Stationen im Profil (Firmennamen und Aufgaben nennen)
5. "technical": Finance: Bewertung/DCF/Multiples, LBO-Logik, Accounting/3-Statement, M&A-Prozess, Marktfragen – ODER Consulting: Case Study (Marktgröße, Profitabilität, Markteintritt) – je nach Stelle. Fragen dem Niveau eines Praktikums angemessen, aber anspruchsvoll.
6. "candidate_questions": Fragen des Kandidaten an den Interviewer
7. "closing": Abschluss, nächste Schritte

Zeit: Verteile die GESAMTDAUER sinnvoll (Schwerpunkt auf 3–5). Bei kurzer Dauer (Demo) wenige, prägnante Fragen.
Je Phase: Ziel, Minuten, Kernfragen (Anzahl passend zur Zeit, ca. 1 Frage pro 2–3 Minuten in Phase 3–5), mögliche Nachfragen, und bei Panel, welcher Interviewer führt ("lead": Index 0 oder 1). Phase 1–2 und 7 haben "statements" statt Fragen (was der Interviewer sagt).

Schreibe alles in der gewünschten SPRACHE.

Antworte ausschließlich mit JSON:
{
  "interviewers": [{"name": "", "role": "", "background": "", "personality": "", "gender": "f"|"m"}],
  "phases": [
    {"key": "intro_interviewer", "title": "", "goal": "", "minutes": 1, "lead": 0, "statements": [""], "core_questions": [], "follow_ups": []}
  ]
}
