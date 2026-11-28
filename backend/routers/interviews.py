"""Interview-Simulator: Vorbereitung (Recherche + Plan), Live-Gespräch, Bewertung, Bericht."""
import json
import threading
from datetime import timedelta

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from sqlmodel import Session, select

import documents
import events
import llm
import profile_store
import runs
from agents import evaluator, interviewer, planner, research
from agents.matcher import profile_brief
from config import DATA_DIR
from db import Application, InterviewSession, Job, engine, utcnow
from sources.details import fetch_description

router = APIRouter(prefix="/api/interviews", tags=["Interview-Simulator"])

DEMO_MINUTES = 9
FULL_MINUTES = 45
_eval_threads: dict[int, list[threading.Thread]] = {}
_locks: dict[int, threading.Lock] = {}

DEMO_JOB = {
    "company": "Limmat Corporate Finance AG",
    "title": "Praktikum M&A / Corporate Finance (6 Monate)",
    "location": "Zürich",
    "portal": "demo",
    "url": "",
    "description": (
        "Limmat Corporate Finance AG ist eine unabhängige M&A-Boutique mit Sitz in Zürich. Wir beraten "
        "Schweizer KMU, Familienunternehmen und Private-Equity-Investoren bei Unternehmensverkäufen, "
        "Nachfolgeregelungen, Akquisitionen und Finanzierungen (Transaktionsvolumen CHF 10–250 Mio.). "
        "Unser Team besteht aus 14 Beraterinnen und Beratern.\n\n"
        "Ihre Aufgaben:\n"
        "• Mitarbeit in laufenden Sell-Side- und Buy-Side-Mandaten\n"
        "• Erstellung von Unternehmensbewertungen (DCF, Trading und Transaction Multiples)\n"
        "• Aufbau und Pflege von Finanzmodellen (3-Statement-Modelle, LBO-Analysen)\n"
        "• Erstellung von Teasern, Information Memoranda und Management-Präsentationen\n"
        "• Branchen- und Marktanalysen, Käufer-Screenings, Datenraum-Koordination\n\n"
        "Ihr Profil:\n"
        "• Studium der Wirtschaftswissenschaften (Bachelor/Master), sehr gute Noten\n"
        "• Erste Praxiserfahrung im M&A, Corporate Finance, Transaction Services oder Private Equity\n"
        "• Sehr gute Excel- und PowerPoint-Kenntnisse, analytisches Denkvermögen\n"
        "• Verhandlungssicheres Deutsch und Englisch\n\n"
        "Start: nach Vereinbarung, Dauer 6 Monate, Pensum 100 %."
    ),
    "dedup_key": "demo|limmat-corporate-finance|praktikum-ma",
}


def ensure_demo_job() -> int:
    with Session(engine) as s:
        j = s.exec(select(Job).where(Job.portal == "demo")).first()
        if not j:
            j = Job(**DEMO_JOB, match_score=None)
            s.add(j)
            s.commit()
            s.refresh(j)
        return j.id


def _lock(sid: int) -> threading.Lock:
    return _locks.setdefault(sid, threading.Lock())


def _out(iv: InterviewSession, j: Job | None) -> dict:
    d = iv.model_dump(exclude={"research_json", "plan_json", "transcript_json", "evals_json", "report_json"})
    d["research"] = json.loads(iv.research_json or "{}")
    d["plan"] = json.loads(iv.plan_json or "{}")
    d["transcript"] = json.loads(iv.transcript_json or "[]")
    d["report"] = json.loads(iv.report_json or "{}")
    # Einzelbewertungen ohne Freitext (für Radar-Diagramm und Zeitachse im Bericht)
    d["evals"] = [{k: e.get(k) for k in ("turn", "phase", "question", "scores")} for e in json.loads(iv.evals_json or "[]")]
    d["job"] = j.model_dump(exclude={"description", "research_json"}) if j else None
    return d


def _load(s: Session, sid: int) -> tuple[InterviewSession, Job | None]:
    iv = s.get(InterviewSession, sid)
    if not iv:
        raise HTTPException(404, "Interview nicht gefunden")
    return iv, s.get(Job, iv.job_id) if iv.job_id else None


# ------------------------------------------------------------------ Auswahl & Liste
@router.get("/options")
def options():
    """Stellen, für die ein Interview simuliert werden kann: Demo-Stelle, Bewerbungen, Top-Treffer."""
    demo_id = ensure_demo_job()
    with Session(engine) as s:
        out = [{"id": demo_id, "label": f"{DEMO_JOB['company']} – {DEMO_JOB['title']}", "group": "Beispiel-Stelle (Demo)"}]
        app_job_ids = [a.job_id for a in s.exec(select(Application)).all() if a.job_id]
        for j in s.exec(select(Job).where(Job.id.in_(app_job_ids))).all():
            out.append({"id": j.id, "label": f"{j.company} – {j.title}", "group": "Meine Bewerbungen"})
        top = s.exec(select(Job).where(Job.match_score >= 75).order_by(Job.match_score.desc()).limit(30)).all()
        for j in top:
            if j.id not in app_job_ids:
                out.append({"id": j.id, "label": f"{j.company} – {j.title} ({j.match_score})", "group": "Top-Treffer aus dem Radar"})
    return out


@router.get("")
def list_interviews():
    with Session(engine) as s:
        rows = s.exec(select(InterviewSession, Job).join(Job, Job.id == InterviewSession.job_id, isouter=True)
                      .order_by(InterviewSession.id.desc())).all()
        res = []
        for iv, j in rows:
            rep = json.loads(iv.report_json or "{}")
            res.append({
                "id": iv.id, "status": iv.status, "language": iv.language, "demo": iv.demo, "panel": iv.panel,
                "created_at": iv.created_at, "company": j.company if j else "", "title": j.title if j else "",
                "grade": rep.get("overall_grade"), "next_round": rep.get("next_round"),
            })
        return res


@router.get("/{sid}")
def get_interview(sid: int):
    with Session(engine) as s:
        return _out(*_load(s, sid))


# ------------------------------------------------------------------ Vorbereitung
class InterviewIn(BaseModel):
    job_id: int
    language: str = "de"
    demo: bool = True
    panel: bool = False
    run_id: str = ""  # vom Frontend erzeugt, damit die Live-Schritte sofort abonniert werden können


@router.post("")
def create_interview(body: InterviewIn):
    profile, _, _ = profile_store.load()
    if not profile:
        raise HTTPException(400, "Kein Profil vorhanden. Bitte zuerst unter „Profil“ den CV analysieren.")
    with Session(engine) as s:
        job = s.get(Job, body.job_id)
        if not job:
            raise HTTPException(404, "Stelle nicht gefunden")
        iv = InterviewSession(job_id=body.job_id, language=body.language if body.language in ("de", "en") else "de",
                              demo=body.demo, panel=body.panel, prep_step="Starte …")
        s.add(iv)
        s.commit()
        s.refresh(iv)
        sid = iv.id
        run = runs.start("interview_prep", f"Interview-Vorbereitung für {job.company}", body.run_id or None,
                         link=f"/interview/{sid}", agent="Planer")
        iv.run_id = run.id
        s.add(iv)
        s.commit()
    runs.thread(_prepare, (sid,), run)
    runs.bind(None)
    return get_interview(sid)


def _reusable_research(s: Session, job_id: int, language: str) -> dict | None:
    """Research derselben Stelle/Sprache aus den letzten 7 Tagen wiederverwenden (spart Zeit + Requests)."""
    since = utcnow() - timedelta(days=7)
    for iv in s.exec(select(InterviewSession).where(InterviewSession.job_id == job_id,
                                                    InterviewSession.language == language)
                     .order_by(InterviewSession.id.desc())).all():
        created = iv.created_at if iv.created_at.tzinfo else iv.created_at.replace(tzinfo=since.tzinfo)
        r = json.loads(iv.research_json or "{}")
        # nur Recherchen mit echten Suchtreffern wiederverwenden
        if r and r.get("search_hits", 0) > 0 and created >= since:
            return r
    return None


def _prepare(sid: int) -> None:
    profile, goals, _ = profile_store.load()
    brief = profile_brief(profile, goals)
    with Session(engine, expire_on_commit=False) as s:
        iv, j = _load(s, sid)

        def step(text):
            iv.prep_step = text
            s.add(iv)
            s.commit()

        try:
            step("Stellenanzeige laden …")
            _load_posting(s, j)
            job = j.model_dump()

            res = _reusable_research(s, j.id, iv.language)
            if res:
                step("Research aus früherer Sitzung übernommen …")
                with runs.step("Recherche aus früherer Sitzung übernommen", agent="Recherche") as st:
                    st.done(f"{res.get('search_hits', 0)} Treffer, {len(res.get('sources') or [])} Quellen")
            else:
                step("Recherche-Agent: Websuche zu Unternehmen, News und typischen Fragen …")
                res = research.run(job, brief, iv.language)
            iv.research_json = json.dumps(res, ensure_ascii=False)
            link = f"/interview/{sid}"
            events.log("Recherche", f"Briefing zu {j.company}: {res.get('search_hits', 0)} Suchtreffer, {len(res.get('sources') or [])} Quellen", link)
            step("Planungs-Agent: Interviewer und 7 Phasen planen …")
            minutes = DEMO_MINUTES if iv.demo else FULL_MINUTES
            plan = planner.run(job, profile, res, iv.language, minutes, iv.panel)
            step("Interviewer: Begrüssung und Firmenvorstellung vorbereiten …")
            plan["opening"] = _pregenerate_opening(plan, res, iv.language)
            iv.plan_json = json.dumps(plan, ensure_ascii=False)
            iv.status = "ready"
            step("Bereit")
            names = ", ".join(p.get("name", "") for p in plan.get("interviewers", []))
            events.log("Planer", f"Interviewplan {j.company}: {minutes} Min., 7 Phasen, Interviewer {names}", link)
            runs.finish(f"Interview mit {names} bereit · {minutes} Min., 7 Phasen", link)
        except Exception as e:  # noqa: BLE001
            iv.status = "error"
            iv.error = str(e)[:500]
            step("Fehler")
            runs.fail(str(e))


def _load_posting(s: Session, j: Job) -> None:
    """Volltext der Anzeige nachladen – als Live-Schritt; Quelle nur, wenn wirklich abgerufen."""
    with runs.step(f"Lade Stellenanzeige ({j.portal})", kind="fetch", agent="Recherche") as st:
        desc = fetch_description(j.portal, j.url, j.description)
        if desc != j.description:
            j.description = desc
            s.add(j)
            s.commit()
            if j.url:
                runs.source(j.url, f"Stellenanzeige: {j.title}")
        st.done(f"{len(j.description or '')} Zeichen")


def _pregenerate_opening(plan: dict, research_data: dict, language: str) -> list:
    """Phase 1 (Begrüssung) und Phase 2 (Firmenvorstellung) schon bei der Vorbereitung erzeugen –
    damit der Interviewer am Anfang ohne Wartezeit spricht. Fehler sind unkritisch (dann live)."""
    try:
        with runs.step("Formuliere Begrüssung (Phase 1)", kind="think", agent="Interviewer"):
            t0 = interviewer.next_turn(plan, research_data, [], 0, 0, 0, language)
        fake = [{"role": "interviewer", "speaker": t0["speaker"], "text": t0["text"], "phase": 0},
                {"role": "candidate", "text": "(kurze Antwort)", "phase": 0}]
        with runs.step("Formuliere Firmenvorstellung (Phase 2)", kind="think", agent="Interviewer"):
            t1 = interviewer.next_turn(plan, research_data, fake, 0, 30, 30, language, no_reaction=True)
        return [t0, {**t1, "phase": max(t1["phase"], 1)}]
    except llm.LLMError:
        return []


def _cached_turn(plan: dict, transcript: list, phase: int) -> dict | None:
    """Vorab erzeugte Eröffnung verwenden: Begrüssung beim Start, Firmenvorstellung nach der ersten Antwort."""
    opening = plan.get("opening") or []
    asked = sum(1 for t in transcript if t["role"] == "interviewer")
    if not transcript and len(opening) > 0:
        return {**opening[0], "reaction": "neutral"}
    if phase == 0 and asked == 1 and len(opening) > 1:
        return {**opening[1], "reaction": "neutral"}
    return None


def _store_turn(iv: InterviewSession, t: dict, elapsed: float) -> dict:
    transcript = json.loads(iv.transcript_json or "[]")
    if t["phase"] != iv.current_phase:
        iv.current_phase = t["phase"]
        iv.phase_started_s = elapsed
    turn = {"role": "interviewer", "speaker": t["speaker"], "text": t["text"], "phase": t["phase"], "t": elapsed}
    transcript.append(turn)
    iv.transcript_json = json.dumps(transcript, ensure_ascii=False)
    return {"turn": turn, "phase": iv.current_phase, "done": t["interview_done"], "reaction": t.get("reaction", "neutral")}


# ------------------------------------------------------------------ Live-Gespräch
def _turn(iv: InterviewSession, elapsed: float) -> dict:
    plan = json.loads(iv.plan_json)
    transcript = json.loads(iv.transcript_json or "[]")
    t = _cached_turn(plan, transcript, iv.current_phase) or interviewer.next_turn(
        plan, json.loads(iv.research_json or "{}"), transcript, iv.current_phase,
        max(0.0, elapsed - iv.phase_started_s), elapsed, iv.language)
    return _store_turn(iv, t, elapsed)


@router.post("/{sid}/start")
def start(sid: int):
    with Session(engine, expire_on_commit=False) as s:
        iv, _ = _load(s, sid)
        if iv.status not in ("ready", "running"):
            raise HTTPException(409, f"Interview ist im Status „{iv.status}“.")
        iv.status = "running"
        iv.transcript_json = "[]"
        iv.evals_json = "[]"
        iv.current_phase = 0
        iv.phase_started_s = 0
        try:
            res = _turn(iv, 0.0)
        except llm.LLMError as e:
            raise HTTPException(503, str(e))
        job = s.get(Job, iv.job_id)
        events.log("Interviewer", f"Interview mit {job.company if job else 'Stelle'} gestartet", f"/interview/{sid}")
        s.add(iv)
        s.commit()
        return res


class AnswerIn(BaseModel):
    text: str
    elapsed_s: float


def _evaluate(sid: int, idx: int, question: str, answer: str, phase_title: str, brief: str) -> None:
    ev = evaluator.eval_answer(question, answer, phase_title, brief)
    ev.update({"turn": idx, "phase": phase_title, "question": question, "answer": answer})
    with _lock(sid), Session(engine) as s:
        iv = s.get(InterviewSession, sid)
        evals = json.loads(iv.evals_json or "[]")
        evals.append(ev)
        iv.evals_json = json.dumps(evals, ensure_ascii=False)
        s.add(iv)
        s.commit()


def _record_answer(sid: int, body: AnswerIn):
    """Antwort ins Transkript schreiben. Gibt eine Funktion zurück, die die stille Bewertung startet
    (beim Stream erst NACH dem Interviewer-Beitrag – sonst konkurrieren beide ums Rate-Limit)."""
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "Leere Antwort.")
    profile, goals, _ = profile_store.load()
    with _lock(sid), Session(engine, expire_on_commit=False) as s:
        iv, _ = _load(s, sid)
        if iv.status != "running":
            raise HTTPException(409, "Interview läuft nicht.")
        plan = json.loads(iv.plan_json)
        transcript = json.loads(iv.transcript_json or "[]")
        last_q = next((t["text"] for t in reversed(transcript) if t["role"] == "interviewer"), "")
        transcript.append({"role": "candidate", "text": text, "phase": iv.current_phase, "t": body.elapsed_s})
        iv.transcript_json = json.dumps(transcript, ensure_ascii=False)
        idx = len(transcript) - 1
        phase_title = plan["phases"][iv.current_phase]["title"]
        s.add(iv)
        s.commit()
    def start_eval():
        th = threading.Thread(target=_evaluate, args=(sid, idx, last_q, text, phase_title, profile_brief(profile, goals)), daemon=True)
        th.start()
        _eval_threads.setdefault(sid, []).append(th)
    return start_eval


@router.post("/{sid}/answer_stream")
def answer_stream(sid: int, body: AnswerIn):
    """Wie /answer, aber gestreamt (NDJSON): meta → sentence … → end.
    Der Raum spricht den ersten Satz, während Gemini den Rest noch schreibt."""
    start_eval = _record_answer(sid, body)
    with Session(engine, expire_on_commit=False) as s:
        iv, _ = _load(s, sid)
        plan = json.loads(iv.plan_json)
        research_data = json.loads(iv.research_json or "{}")
        transcript = json.loads(iv.transcript_json or "[]")
        phase, phase_started, lang = iv.current_phase, iv.phase_started_s, iv.language
    elapsed = body.elapsed_s

    def line(obj: dict) -> str:
        return json.dumps(obj, ensure_ascii=False) + "\n"

    def gen():
        try:
            yield from _gen()
        finally:
            start_eval()

    def _gen():
        result = None
        try:
            cached = _cached_turn(plan, transcript, phase)
            if cached:
                yield line({"type": "meta", "speaker": cached["speaker"], "phase": cached["phase"],
                            "reaction": "neutral", "done": False})
                sentences, rest = interviewer.split_sentences(cached["text"] + " ")
                for snt in sentences + ([rest.strip()] if rest.strip() else []):
                    yield line({"type": "sentence", "text": snt})
                result = cached
            else:
                for kind, data in interviewer.next_turn_stream(plan, research_data, transcript, phase,
                                                               max(0.0, elapsed - phase_started), elapsed, lang):
                    if kind == "meta":
                        yield line({"type": "meta", "speaker": data["speaker"], "phase": data["phase"],
                                    "reaction": data["reaction"], "done": data["interview_done"]})
                    elif kind == "sentence":
                        yield line({"type": "sentence", "text": data})
                    else:
                        result = data
        except llm.LLMError as e:
            yield line({"type": "error", "message": str(e)})
            return
        if not result or not result.get("text"):
            yield line({"type": "error", "message": "Leere Antwort vom Modell."})
            return
        with _lock(sid), Session(engine, expire_on_commit=False) as s:
            iv2, _ = _load(s, sid)
            res = _store_turn(iv2, result, elapsed)
            s.add(iv2)
            s.commit()
        yield line({"type": "end", **res})

    return StreamingResponse(gen(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@router.post("/{sid}/answer")
def answer(sid: int, body: AnswerIn):
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "Leere Antwort.")
    profile, goals, _ = profile_store.load()
    with _lock(sid), Session(engine, expire_on_commit=False) as s:
        iv, _ = _load(s, sid)
        if iv.status != "running":
            raise HTTPException(409, "Interview läuft nicht.")
        plan = json.loads(iv.plan_json)
        transcript = json.loads(iv.transcript_json or "[]")
        last_q = next((t["text"] for t in reversed(transcript) if t["role"] == "interviewer"), "")
        transcript.append({"role": "candidate", "text": text, "phase": iv.current_phase, "t": body.elapsed_s})
        iv.transcript_json = json.dumps(transcript, ensure_ascii=False)
        idx = len(transcript) - 1
        phase_title = plan["phases"][iv.current_phase]["title"]
        s.add(iv)
        s.commit()
    # Stille Bewertung im Hintergrund – blockiert das Gespräch nicht
    th = threading.Thread(target=_evaluate, args=(sid, idx, last_q, text, phase_title, profile_brief(profile, goals)), daemon=True)
    th.start()
    _eval_threads.setdefault(sid, []).append(th)
    with _lock(sid), Session(engine, expire_on_commit=False) as s:
        iv, _ = _load(s, sid)
        try:
            res = _turn(iv, body.elapsed_s)
        except llm.LLMError as e:
            raise HTTPException(503, str(e))
        s.add(iv)
        s.commit()
        return res


class FinishIn(BaseModel):
    elapsed_s: float = 0
    run_id: str = ""


@router.post("/{sid}/finish")
def finish(sid: int, body: FinishIn):
    with Session(engine) as s:
        _, j0 = _load(s, sid)
        company = j0.company if j0 else "Interview"
    with runs.running("report", f"Interview-Bericht für {company}", body.run_id or None,
                      link=f"/interview/{sid}/bericht", agent="Bewerter"):
        return _finish(sid, body)


def _finish(sid: int, body: FinishIn):
    pending = [th for th in _eval_threads.pop(sid, []) if th.is_alive()]
    with runs.step(f"Warte auf {len(pending)} laufende Einzelbewertung(en)" if pending else "Einzelbewertungen liegen vor",
                   kind="think", agent="Bewerter"):
        for th in pending:
            th.join(timeout=45)
    profile, goals, _ = profile_store.load()
    with Session(engine, expire_on_commit=False) as s:
        iv, j = _load(s, sid)
        transcript = json.loads(iv.transcript_json or "[]")
        if not any(t["role"] == "candidate" for t in transcript):
            iv.status = "aborted"
            iv.finished_at = utcnow()
            s.add(iv)
            s.commit()
            return _out(iv, j)
        try:
            rep = evaluator.report(j.model_dump() if j else {}, json.loads(iv.plan_json), transcript,
                                   json.loads(iv.evals_json or "[]"), profile_brief(profile, goals))
        except llm.LLMError as e:
            raise HTTPException(503, f"Bericht konnte nicht erstellt werden: {e}")
        rep["duration_s"] = body.elapsed_s
        iv.report_json = json.dumps(rep, ensure_ascii=False)
        iv.status = "finished"
        iv.finished_at = utcnow()
        s.add(iv)
        s.commit()
        grade = str(rep.get('overall_grade', '–')).replace('.', ',')
        events.log("Bewerter", f"Interview-Bericht {j.company if j else ''} fertig: Note {grade}", f"/interview/{sid}/bericht")
        runs.finish(f"Bericht fertig · Note {grade}")
        return _out(iv, j)


@router.get("/{sid}/report.pdf")
def report_pdf(sid: int):
    with Session(engine) as s:
        iv, j = _load(s, sid)
        rep = json.loads(iv.report_json or "{}")
        if not rep:
            raise HTTPException(404, "Noch kein Bericht vorhanden.")
        evals = json.loads(iv.evals_json or "[]")
    path = DATA_DIR / "interviews" / f"Interview_Bericht_{sid}.pdf"
    path.parent.mkdir(parents=True, exist_ok=True)
    documents.report_pdf(path, j.company if j else "", j.title if j else "", rep, evals)
    return FileResponse(path, filename=f"Interview-Bericht_{documents._slug(j.company if j else 'Interview')}.pdf")


@router.delete("/{sid}")
def delete_interview(sid: int):
    with Session(engine) as s:
        iv, _ = _load(s, sid)
        s.delete(iv)
        s.commit()
    return {"ok": True}
