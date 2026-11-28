"""Interviewer-Agent: erzeugt den jeweils nächsten Gesprächsbeitrag (eine Frage pro Runde).

Die Phasennummern verwaltet der Server. Das Modell entscheidet nur, ob sein Beitrag die
nächste Phase beginnt (starts_next_phase) – so kann es sich nicht verzählen.

Ausgabe wird gestreamt: erste Zeile = Steuerdaten (JSON), danach der gesprochene Text.
So kann der Raum den ersten Satz schon sprechen, während der Rest noch generiert wird.
"""
import json
import re

import llm

HISTORY_TURNS = 16
REACTIONS = {"positiv", "neutral", "skeptisch"}
# Abkürzungen, nach denen KEIN Satzende ist
_ABBR = re.compile(r"(?:\b(?:z|B|d|h|u|a|bzw|ca|Dr|Mio|Mrd|Nr|inkl|evtl|etc|vgl|Prof|Hr|Fr|St|e\.g|i\.e|Mr|Ms|Mrs))\.$", re.I)


def _phase_view(p: dict, nr: int) -> dict:
    return {
        "nr": nr, "titel": p.get("title"), "ziel": p.get("goal"), "minuten": p.get("minutes"), "lead": p.get("lead", 0),
        "inhalte": p.get("statements"), "kernfragen": p.get("core_questions"), "nachfragen": p.get("follow_ups"),
    }


def _build_prompt(plan, research, transcript, phase, phase_elapsed, total_elapsed, language, no_reaction=False):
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
                      f"(Phase 2, 70–100 Wörter, speaker = {lead2}): Unternehmen, Team, Aufgaben in der Rolle. "
                      f"Nicht nur ankündigen – halte sie. Ende mit der kurzen Frage, ob das soweit klar ist. "
                      f"starts_next_phase: true. (Ausnahme von der 2–3-Sätze-Regel.)")
    elif phase == 1:
        status.append("Die Unternehmensvorstellung ist erledigt. Beginne jetzt Phase 3: Bitte den Kandidaten, "
                      "sich vorzustellen und seine Motivation zu schildern. starts_next_phase: true.")
    elif total_over and phase < 5:
        status.append("GESAMTZEIT ABGELAUFEN: Jetzt höflich zu 'Fragen des Kandidaten' bzw. Abschluss überleiten (starts_next_phase: true).")
    elif phase_over and phase < 6:
        status.append("PHASENZEIT ABGELAUFEN: Mit diesem Beitrag die nächste Phase beginnen (starts_next_phase: true).")
    if no_reaction:
        status.append("Die letzte Antwort des Kandidaten ist nicht bekannt: Reagiere NICHT inhaltlich darauf. reaction: neutral.")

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
    return prompt, total_over


def split_sentences(buf: str) -> tuple[list[str], str]:
    """Trennt fertige Sätze ab; der unvollständige Rest bleibt im Puffer."""
    out, start = [], 0
    for m in re.finditer(r"[.!?…]+[\"“”»]?\s+", buf):
        candidate = buf[start:m.end()].strip()
        if _ABBR.search(buf[start:m.start() + 1].strip()) or len(candidate) < 4:
            continue
        out.append(candidate)
        start = m.end()
    return out, buf[start:]


def _parse_meta(line: str) -> dict:
    try:
        m = re.search(r"\{.*\}", line)
        return json.loads(m.group(0)) if m else {}
    except json.JSONDecodeError:
        return {}


def next_turn_stream(plan: dict, research: dict, transcript: list, phase: int, phase_elapsed: float,
                     total_elapsed: float, language: str, no_reaction: bool = False):
    """Generator: ("meta", {...}), dann ("sentence", "...") je fertigem Satz, zuletzt ("end", Ergebnis)."""
    prompt, total_over = _build_prompt(plan, research, transcript, phase, phase_elapsed, total_elapsed, language, no_reaction)
    phases = plan["phases"]
    n_int = len(plan["interviewers"])
    meta, meta_done, buf, text = {}, False, "", ""

    def resolve(meta: dict) -> dict:
        advance = bool(meta.get("starts_next_phase")) and bool(transcript)
        new_phase = min(phase + 1, 6) if advance else phase
        if total_over and new_phase < 5:
            new_phase = 5  # Zeit um: mindestens zu den Kandidatenfragen springen
        try:
            speaker = int(meta.get("speaker", phases[new_phase].get("lead", 0)))
        except (TypeError, ValueError):
            speaker = 0
        reaction = meta.get("reaction") if meta.get("reaction") in REACTIONS else "neutral"
        return {"speaker": speaker if 0 <= speaker < n_int else 0, "phase": new_phase, "reaction": reaction,
                "interview_done": bool(meta.get("interview_done")) and new_phase == 6}

    for chunk in llm.generate_stream(prompt, system=llm.load_prompt("interviewer"), temperature=0.7, fast=True):
        buf += chunk
        if not meta_done:
            stripped = buf.lstrip()
            if stripped and not stripped.startswith("{"):
                meta_done, info = True, resolve({})  # Modell hat die Steuerzeile vergessen
                yield "meta", info
            elif "\n" in buf:
                line, buf = buf.split("\n", 1)
                meta, meta_done = _parse_meta(line), True
                info = resolve(meta)
                yield "meta", info
            else:
                continue
        sentences, buf = split_sentences(buf)
        for s in sentences:
            s = _strip_name(s, plan)
            text += (" " if text else "") + s
            yield "sentence", s
    if not meta_done:
        info = resolve(_parse_meta(buf))
        yield "meta", info
        buf = re.sub(r"^\s*\{.*?\}\s*", "", buf, flags=re.S)
    rest = _strip_name(buf.strip(), plan)
    if rest:
        text += (" " if text else "") + rest
        yield "sentence", rest
    yield "end", {**info, "text": text.strip()}


def _strip_name(s: str, plan: dict) -> str:
    # Namens-Präfix entfernen, falls das Modell doch "Name: ..." schreibt
    for i in plan["interviewers"]:
        if s.startswith(f"{i['name']}:"):
            return s[len(i["name"]) + 1:].strip()
    return s


def next_turn(plan: dict, research: dict, transcript: list, phase: int, phase_elapsed: float,
              total_elapsed: float, language: str, no_reaction: bool = False) -> dict:
    """Nicht gestreamte Variante (Vorab-Erzeugung, Textmodus): Stream vollständig einsammeln."""
    result = {}
    for kind, data in next_turn_stream(plan, research, transcript, phase, phase_elapsed, total_elapsed, language, no_reaction):
        if kind == "end":
            result = data
    return result
