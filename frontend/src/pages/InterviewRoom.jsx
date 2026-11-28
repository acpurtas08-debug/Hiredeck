import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Loader2, Mic, MicOff, Pause, Play, Send, Square, X } from "lucide-react";
import Avatar from "../components/Avatar.jsx";
import { api } from "../api.js";
import { createRecognizer, loadVoices, pickVoices, recognitionSupported, speak } from "../lib/speech.js";

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const SILENCE_MS = 2600; // Sprechpause, nach der die Antwort automatisch abgeschickt wird

export default function InterviewRoom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [iv, setIv] = useState(null);
  const [status, setStatus] = useState("intro"); // intro | speaking | listening | thinking | paused | finishing
  const [mode, setMode] = useState(recognitionSupported() ? "auto" : "text"); // auto | ptt | text
  const [phase, setPhase] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [line, setLine] = useState(null); // {speaker, text}
  const [spokenTo, setSpokenTo] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [answer, setAnswer] = useState({ final: "", interim: "" });
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [pttDown, setPttDown] = useState(false);

  const statusRef = useRef(status);
  const elapsedRef = useRef(0);
  const voicesRef = useRef([]);
  const cancelSpeakRef = useRef(null);
  const recRef = useRef(null);
  const modeRef = useRef(mode);
  const submittingRef = useRef(false);
  const handleTurnRef = useRef(() => {});
  const lastDoneRef = useRef(false);
  statusRef.current = status;
  modeRef.current = mode;

  useEffect(() => {
    api.get(`/api/interviews/${id}`).then((d) => {
      setIv(d);
      loadVoices().then(() => {
        voicesRef.current = pickVoices(d.language, d.plan.interviewers || []);
      });
    }).catch((e) => setError(e.message));
    return () => {
      cancelSpeakRef.current?.();
      recRef.current?.stop();
    };
  }, [id]);

  // Timer läuft nur, während das Gespräch aktiv ist
  useEffect(() => {
    if (!["speaking", "listening", "thinking"].includes(status)) return;
    const t = setInterval(() => {
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
    }, 1000);
    return () => clearInterval(t);
  }, [status]);

  const plan = iv?.plan;
  const interviewers = plan?.interviewers || [];

  // ---------------------------------------------------------------- Ablauf
  const finish = useCallback(async () => {
    cancelSpeakRef.current?.();
    recRef.current?.stop();
    setStatus("finishing");
    try {
      const res = await api.post(`/api/interviews/${id}/finish`, { elapsed_s: elapsedRef.current });
      navigate(res.status === "finished" ? `/interview/${id}/bericht` : `/interview/${id}`);
    } catch (e) {
      setError(e.message);
      setStatus("paused");
    }
  }, [id, navigate]);

  const submit = useCallback(async (text) => {
    if (submittingRef.current) return;
    const clean = (text || "").trim();
    recRef.current?.stop();
    if (!clean) {
      if (modeRef.current === "auto" && statusRef.current === "listening") recRef.current?.start();
      return;
    }
    submittingRef.current = true;
    setStatus("thinking");
    setAnswer({ final: clean, interim: "" });
    setTyped("");
    try {
      const res = await api.post(`/api/interviews/${id}/answer`, { text: clean, elapsed_s: elapsedRef.current });
      handleTurnRef.current(res); // Ref: immer die aktuelle Version (mit geladenen Interviewern/Stimmen)
    } catch (e) {
      setError(e.message);
      setStatus("listening");
    } finally {
      submittingRef.current = false;
    }
  }, [id]);

  const startListening = useCallback(() => {
    if (statusRef.current === "paused") return;
    setStatus("listening");
    setAnswer({ final: "", interim: "" });
    if (modeRef.current === "text") return;
    recRef.current?.stop();
    recRef.current = createRecognizer({
      language: iv?.language || "de",
      silenceMs: modeRef.current === "auto" ? SILENCE_MS : 0,
      onText: (final, interim) => setAnswer({ final, interim }),
      onSilence: () => {
        if (modeRef.current === "auto" && statusRef.current === "listening") submit(recRef.current?.text());
      },
      onError: (msg) => setError(msg),
    });
    if (modeRef.current === "auto") recRef.current?.start();
  }, [iv, submit]);

  const handleTurn = useCallback((res) => {
    const t = res.turn;
    lastDoneRef.current = res.done;
    setPhase(res.phase);
    setLine(t);
    setSpokenTo(0);
    setStatus("speaking");
    const person = interviewers[t.speaker] || {};
    cancelSpeakRef.current = speak(t.text, {
      voice: voicesRef.current[t.speaker],
      language: iv?.language,
      gender: person.gender,
      onBoundary: (idx) => {
        setSpokenTo(idx);
        setPulse((p) => p + 1);
      },
      onEnd: () => {
        setSpokenTo(t.text.length);
        if (statusRef.current === "paused") return;
        if (res.done) finish();
        else startListening();
      },
    });
  }, [interviewers, iv, finish, startListening]);
  handleTurnRef.current = handleTurn;

  const start = async () => {
    setError("");
    setStatus("thinking");
    try {
      // Mikrofon-Freigabe früh anfragen, damit der Dialog nicht mitten im Gespräch kommt
      if (mode !== "text") await navigator.mediaDevices?.getUserMedia({ audio: true }).then((s) => s.getTracks().forEach((x) => x.stop()));
    } catch {
      setError("Kein Mikrofon-Zugriff – du kannst per Textfeld antworten.");
      setMode("text");
    }
    try {
      handleTurn(await api.post(`/api/interviews/${id}/start`));
    } catch (e) {
      setError(e.message);
      setStatus("intro");
    }
  };

  // Interviewer unterbrechen: Sprachausgabe abbrechen und direkt zur eigenen Antwort
  const skipSpeech = () => {
    if (statusRef.current !== "speaking") return;
    cancelSpeakRef.current?.();
    if (line) setSpokenTo(line.text.length);
    if (line && lastDoneRef.current) finish();
    else startListening();
  };

  const submitTyped = () => {
    if (!typed.trim()) return;
    if (statusRef.current === "speaking") {
      cancelSpeakRef.current?.();
      if (line) setSpokenTo(line.text.length);
    }
    if (["speaking", "listening"].includes(statusRef.current)) submit(typed);
  };

  const pause = () => {
    cancelSpeakRef.current?.();
    recRef.current?.stop();
    if (line) setSpokenTo(line.text.length);
    setStatus("paused");
  };

  const resume = () => {
    statusRef.current = "listening";
    startListening();
  };

  const abort = () => {
    if (confirm("Interview beenden? Mit mindestens einer Antwort wird ein Bericht erstellt.")) finish();
  };

  // Push-to-talk per Leertaste
  useEffect(() => {
    if (mode !== "ptt") return;
    const down = (e) => {
      if (e.code !== "Space" || e.repeat || e.target.tagName === "INPUT") return;
      e.preventDefault();
      if (statusRef.current === "listening" && !pttDown) {
        setPttDown(true);
        recRef.current?.start();
      }
    };
    const up = (e) => {
      if (e.code !== "Space" || e.target.tagName === "INPUT") return;
      e.preventDefault();
      if (pttDown) {
        setPttDown(false);
        recRef.current?.stop(); // letzte Wörter kommen erst nach dem Stopp als "final"
                    setTimeout(() => submit(recRef.current?.text()), 700);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [mode, pttDown, submit]);

  if (!iv) return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 text-slate-400">{error || "Lade …"}</div>;

  const phases = plan.phases || [];
  const speakerIdx = line?.speaker ?? phases[phase]?.lead ?? 0;
  const total = plan.total_minutes * 60;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Kopfzeile: Firma, Phasen, Timer, Steuerung */}
      <header className="flex items-center gap-6 border-b border-white/10 px-8 py-4">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{iv.job?.company}</div>
          <div className="truncate text-xs text-slate-400">{iv.job?.title}</div>
        </div>
        <div className="flex flex-1 items-center gap-1.5">
          {phases.map((p, i) => (
            <div key={i} className="flex-1" title={`${i + 1}. ${p.title} (${p.minutes} Min)`}>
              <div className={`h-1.5 rounded-full transition-colors ${i < phase ? "bg-indigo-400" : i === phase ? "bg-white" : "bg-white/15"}`} />
              <div className={`mt-1.5 truncate text-[11px] ${i === phase ? "text-white" : "text-slate-500"}`}>{i === phase ? `${i + 1}. ${p.title}` : i + 1}</div>
            </div>
          ))}
        </div>
        <div className={`font-mono text-lg tabular-nums ${elapsed > total ? "text-amber-400" : "text-slate-200"}`}>
          {fmt(elapsed)} <span className="text-sm text-slate-500">/ {fmt(total)}</span>
        </div>
        <div className="flex gap-2">
          {status === "paused" ? (
            <button onClick={resume} className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/20">
              <Play size={15} /> Weiter
            </button>
          ) : (
            <button
              onClick={pause}
              disabled={status === "intro" || status === "finishing"}
              className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/20 disabled:opacity-40"
            >
              <Pause size={15} /> Pause
            </button>
          )}
          <button
            onClick={status === "intro" ? () => navigate(`/interview/${id}`) : abort}
            disabled={status === "finishing"}
            className="flex items-center gap-1.5 rounded-lg bg-rose-500/20 px-3 py-2 text-sm text-rose-200 hover:bg-rose-500/30 disabled:opacity-40"
          >
            {status === "intro" ? <X size={15} /> : <Square size={14} />} {status === "intro" ? "Zurück" : "Beenden"}
          </button>
        </div>
      </header>

      {/* Bühne */}
      <main className="flex flex-1 flex-col items-center justify-center gap-10 px-8">
        <div className="flex items-end justify-center gap-16">
          {interviewers.map((p, i) => (
            <Avatar
              key={i}
              gender={p.gender}
              name={p.name}
              role={p.role}
              speaking={status === "speaking" && speakerIdx === i}
              pulse={speakerIdx === i ? pulse : 0}
              active={interviewers.length === 1 || speakerIdx === i}
              size={interviewers.length > 1 ? 220 : 260}
            />
          ))}
        </div>

        {/* Untertitel */}
        <div className="min-h-[96px] w-full max-w-3xl text-center">
          {status === "intro" ? (
            <div className="space-y-5">
              <p className="text-lg text-slate-300">
                {interviewers.length > 1 ? "Ihre Interviewer sind bereit." : "Ihr Interviewer ist bereit."} Dauer ca. {plan.total_minutes} Minuten, 7 Phasen.
              </p>
              <div className="flex justify-center gap-2 text-sm">
                {[
                  ["auto", "Automatisch (Sprechpause = Antwort fertig)"],
                  ["ptt", "Push-to-talk (Leertaste halten)"],
                  ["text", "Nur Text"],
                ].map(([m, label]) => (
                  <button
                    key={m}
                    disabled={m !== "text" && !recognitionSupported()}
                    onClick={() => setMode(m)}
                    className={`rounded-full border px-4 py-1.5 transition disabled:opacity-30 ${mode === m ? "border-indigo-400 bg-indigo-500/30" : "border-white/20 hover:border-white/40"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button onClick={start} className="rounded-xl bg-indigo-500 px-8 py-3 text-base font-semibold shadow-lg shadow-indigo-500/30 hover:bg-indigo-400">
                Interview starten
              </button>
            </div>
          ) : line ? (
            <>
              <div className="mb-2 text-xs tracking-wider text-indigo-300 uppercase">{interviewers[line.speaker]?.name}</div>
              <p className="text-xl leading-relaxed">
                <span className="text-white">{line.text.slice(0, spokenTo)}</span>
                <span className="text-slate-500">{line.text.slice(spokenTo)}</span>
              </p>
            </>
          ) : (
            <Loader2 className="mx-auto animate-spin text-slate-500" />
          )}
        </div>
      </main>

      {/* Kandidaten-Bereich */}
      {status !== "intro" && (
        <footer className="border-t border-white/10 bg-black/20 px-8 py-5">
          <div className="mx-auto flex max-w-4xl items-center gap-5">
            <div className="flex w-56 shrink-0 items-center gap-3 text-sm">
              {status === "listening" && (
                <>
                  <span className="relative flex h-3 w-3">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400" />
                  </span>
                  <span className="text-emerald-300">
                    {mode === "auto" ? "Sie sind dran – sprechen Sie" : mode === "ptt" ? (pttDown ? "Aufnahme läuft …" : "Leertaste halten zum Sprechen") : "Antwort eintippen"}
                  </span>
                </>
              )}
              {status === "speaking" && (
                <span className="flex items-center gap-2 text-slate-400">
                  Interviewer spricht …
                  <button onClick={skipSpeech} className="rounded-md bg-white/10 px-2 py-0.5 text-xs text-slate-200 hover:bg-white/20">
                    Überspringen
                  </button>
                </span>
              )}
              {status === "thinking" && (
                <span className="flex items-center gap-2 text-slate-400">
                  <Loader2 size={14} className="animate-spin" /> Interviewer denkt nach …
                </span>
              )}
              {status === "paused" && <span className="text-amber-300">Pausiert</span>}
              {status === "finishing" && (
                <span className="flex items-center gap-2 text-indigo-300">
                  <Loader2 size={14} className="animate-spin" /> Bewertungs-Agent schreibt den Bericht …
                </span>
              )}
            </div>

            <div className="min-h-[44px] flex-1 rounded-xl bg-white/5 px-4 py-2.5 text-sm">
              {mode !== "text" && (answer.final || answer.interim) ? (
                <span>
                  {answer.final} <span className="text-slate-400">{answer.interim}</span>
                </span>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitTyped();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    value={typed}
                    onChange={(e) => setTyped(e.target.value)}
                    disabled={!["listening", "speaking"].includes(status)}
                    placeholder={mode === "text" ? "Antwort eintippen und Enter drücken" : "… oder hier tippen (Fallback)"}
                    className="flex-1 bg-transparent text-white placeholder-slate-500 outline-none disabled:opacity-50"
                  />
                  <button type="submit" disabled={!["listening", "speaking"].includes(status) || !typed.trim()} className="text-slate-400 hover:text-white disabled:opacity-30">
                    <Send size={16} />
                  </button>
                </form>
              )}
            </div>

            {mode !== "text" && (
              <button
                onPointerDown={() => {
                  if (mode === "ptt" && status === "listening") {
                    setPttDown(true);
                    recRef.current?.start();
                  }
                }}
                onPointerUp={() => {
                  if (mode === "ptt" && pttDown) {
                    setPttDown(false);
                    recRef.current?.stop(); // letzte Wörter kommen erst nach dem Stopp als "final"
                    setTimeout(() => submit(recRef.current?.text()), 700);
                  }
                }}
                onClick={() => {
                  if (mode === "auto" && status === "listening") submit(recRef.current?.text() || answer.final);
                }}
                disabled={status !== "listening"}
                title={mode === "auto" ? "Antwort sofort abschicken" : "Halten zum Sprechen"}
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full transition disabled:opacity-30 ${
                  status === "listening" ? (pttDown || mode === "auto" ? "bg-emerald-500 shadow-lg shadow-emerald-500/40" : "bg-white/15 hover:bg-white/25") : "bg-white/10"
                }`}
              >
                {status === "listening" ? <Mic size={22} /> : <MicOff size={22} />}
              </button>
            )}
          </div>
          {error && <p className="mx-auto mt-3 max-w-4xl text-center text-sm text-rose-300">{error}</p>}
        </footer>
      )}
      {status === "intro" && error && <p className="pb-6 text-center text-sm text-rose-300">{error}</p>}
    </div>
  );
}
