"""Interviewer-Agent: erzeugt den jeweils nächsten Gesprächsbeitrag (eine Frage pro Runde).

Die Phasennummern verwaltet der Server. Das Modell entscheidet nur, ob sein Beitrag die
nächste Phase beginnt (starts_next_phase) – so kann es sich nicht verzählen.
"""
import json

import llm

HISTORY_TURNS = 16


def _phase_view(p: dict, nr: int) -> dict:
    return {
        "nr": nr, "titel": p.get("title"), "ziel": p.get("goal"), "minuten": p.get("minutes"), "lead": p.get("lead", 0),
        "inhalte": p.get("statements"), "kernfragen": p.get("core_questions"), "nachfragen": p.get("follow_ups"),
    }


def next_turn(plan: dict, research: dict, transcript: list, phase: int, phase_elapsed: float,
              total_elapsed: float, language: str) -> dict:
    phases = plan["phases"]
    cur = phases[phase]
    total = plan["total_minutes"]
    phase_over = phase_elapsed / 60 >= cur["minutes"]
    total_over = total_elapsed / 60 >= total
    asked = sum(1 for t in transcript if t["role"] == "interviewer" and t.get("phase") == phase)
    answered = sum(1 for t in transcript if t["role"] == "candidate" and t.get("phase") == phase)

    status = [
        f"Aktuelle Phase {phase + 1} von 7. Zeit in dieser Phase: {phase_elapsed / 60:.1f} von {cur['minutes']} Min.",
        f"Beiträge des Interviewers in dieser Phase: {asked}, Antworten des Kandidaten: {answered}.",
        f"Gesamtzeit: {total_elapsed / 60:.1f} von {total} Min.",
    ]
    lead2 = phases[1].get("lead", 0)
    if not transcript:
        status.append("Das Gespräch beginnt jetzt mit Phase 1. starts_next_phase: false. Endet mit einer kurzen, "
                      "lockeren Frage an den Kandidaten (z. B. ob er gut hergefunden hat).")
    elif phase == 0:
        # Ansprache-Phasen fest steuern: sonst kündigt das Modell die Firmenvorstellung nur an
        status.append(f"Phase 1 ist erledigt. Dein Beitrag IST JETZT die vollständige Unternehmensvorstellung "
                      f"(Phase 2, 80–110 Wörter, speaker = {lead2}): Unternehmen, Team, Aufgaben in der Rolle. "
                      f"Nicht nur ankündigen – halte sie. Ende mit der kurzen Frage, ob das soweit klar ist. "
                      f"starts_next_phase: true.")
    elif phase == 1:
        status.append("Die Unternehmensvorstellung ist erledigt. Beginne jetzt Phase 3: Bitte den Kandidaten, "
                      "sich vorzustellen und seine Motivation zu schildern. starts_next_phase: true.")
    elif total_over and phase < 5:
        status.append("GESAMTZEIT ABGELAUFEN: Jetzt höflich zu 'Fragen des Kandidaten' bzw. Abschluss überleiten (starts_next_phase: true).")
    elif phase_over and phase < 6:
        status.append("PHASENZEIT ABGELAUFEN: Mit diesem Beitrag die nächste Phase beginnen (starts_next_phase: true).")

    nxt = phases[phase + 1] if phase < 6 else None
    slim_research = {k: research.get(k) for k in ("company_overview", "business_model", "team_and_role", "culture", "recent_news")}
    history = [
        {"wer": (plan["interviewers"][t.get("speaker", 0)]["name"] if t["role"] == "interviewer" else "Kandidat"),
         "phase": t.get("phase", 0) + 1, "text": t["text"]}
        for t in transcript[-HISTORY_TURNS:]
    ]
    prompt = (
        f"SPRACHE: {'Deutsch (Sie-Form)' if language == 'de' else 'Englisch'}\n\n"
        f"INTERVIEWER:\n{json.dumps([{**i, 'index': n} for n, i in enumerate(plan['interviewers'])], ensure_ascii=False)}\n\n"
        f"AKTUELLE PHASE:\n{json.dumps(_phase_view(cur, phase + 1), ensure_ascii=False)}\n\n"
        f"NÄCHSTE PHASE:\n{json.dumps(_phase_view(nxt, phase + 2), ensure_ascii=False) if nxt else '(keine – dies ist der Abschluss)'}\n\n"
        f"PHASEN-STATUS:\n" + "\n".join(status) + "\n\n"
        f"RESEARCH:\n{json.dumps(slim_research, ensure_ascii=False)}\n\n"
        f"GESPRÄCHSVERLAUF (älteste zuerst):\n{json.dumps(history, ensure_ascii=False) if history else '(noch leer)'}"
    )
    out = llm.generate(prompt, system=llm.load_prompt("interviewer"), json_mode=True, temperature=0.7,
                       use_cache=False, fast=True, max_retries=4)

    advance = bool(out.get("starts_next_phase")) and bool(transcript)
    new_phase = min(phase + 1, 6) if advance else phase
    if total_over and new_phase < 5:
        new_phase = 5  # Zeit um: mindestens zu den Kandidatenfragen springen
    n_int = len(plan["interviewers"])
    try:
        speaker = int(out.get("speaker", phases[new_phase].get("lead", 0)))
    except (TypeError, ValueError):
        speaker = 0
    text = str(out.get("text", "")).strip()
    # Namens-Präfix entfernen, falls das Modell doch "Name: ..." schreibt
    for i in plan["interviewers"]:
        if text.startswith(f"{i['name']}:"):
            text = text[len(i["name"]) + 1:].strip()
    return {
        "speaker": speaker if 0 <= speaker < n_int else 0,
        "text": text,
        "phase": new_phase,
        "interview_done": bool(out.get("interview_done")) and new_phase == 6,
    }
