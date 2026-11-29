"""Bewertungs-Agent: bewertet still jede Antwort und schreibt am Ende den Bericht."""
import json

import llm


def eval_answer(question: str, answer: str, phase_title: str, profile_brief: str) -> dict:
    prompt = (
        f"PHASE: {phase_title}\n\nFRAGE:\n{question}\n\nANTWORT:\n{answer}\n\nPROFIL:\n{profile_brief}"
    )
    try:
        # starkes Modell: läuft im Hintergrund, blockiert also das Gespräch nicht
        return llm.generate(prompt, system=llm.load_prompt("evaluator_answer"), json_mode=True,
                            temperature=0.2, max_retries=3)
    except llm.LLMError as e:
        return {"error": str(e)[:200]}


def report(job: dict, plan: dict, transcript: list, evals: list, profile_brief: str) -> dict:
    phases = [p["title"] for p in plan["phases"]]
    convo = [
        {"wer": "Interviewer" if t["role"] == "interviewer" else "Kandidat", "phase": phases[t.get("phase", 0)], "text": t["text"]}
        for t in transcript
    ]
    prompt = (
        f"STELLE: {job.get('title')} bei {job.get('company')}\n\n"
        f"PHASEN: {json.dumps(phases, ensure_ascii=False)}\n\n"
        f"GESPRÄCHSVERLAUF:\n{json.dumps(convo, ensure_ascii=False)}\n\n"
        f"EINZELBEWERTUNGEN:\n{json.dumps([e for e in evals if e], ensure_ascii=False)}\n\n"
        f"PROFIL:\n{profile_brief}"
    )
    return llm.generate(prompt, system=llm.load_prompt("evaluator_report"), json_mode=True, label="Bewertungs-Agent schreibt den Bericht", agent="Bewerter",
                        temperature=0.3, use_cache=False)
