import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Gauge, Loader2, Mic, MicOff, Pause, Play, Send, Settings2, Square, X } from "lucide-react";
import AgentRun from "../components/agent/AgentRun.jsx";
import { newRunId } from "../lib/runs.js";
import Stage3D from "../components/room/Stage3D.jsx";
import { createHeadQueue, loadHeadTTS, VOICES, warmup } from "../lib/headtts.js";
import Avatar from "../components/Avatar.jsx";
import { api } from "../api.js";
import { createRecognizer, createSpeechQueue, loadVoices, pickVoices, recognitionSupported, watchVoice } from "../lib/speech.js";

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Kurze Sofort-Reaktion, während Gemini die eigentliche Antwort schreibt (nie zweimal dieselbe hintereinander)
const ACKS = {
  de: ["Mhm, okay.", "Alles klar.", "Verstehe.", "Interessant.", "Okay, danke.", "Gut."],
  en: ["Right.", "Got it.", "Okay, makes sense.", "I see.", "Okay, thanks."],
};

const SETTINGS_KEY = "interview_settings";
const DEFAULTS = { rate: 1.12, silenceMs: 800, interrupt: false, debug: false, room3d: true, webcam: true, headtts: true };
const loadSettings = () => {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
  } catch {
    return DEFAULTS;
  }
};

export default function InterviewRoom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [iv, setIv] = useState(null);
  const [status, setStatus] = useState("intro"); // intro | speaking | listening | paused | finishing
  const [talking, setTalking] = useState(false); // Sprachausgabe gerade hörbar
  const [waiting, setWaiting] = useState(false); // Antwort vom Modell noch unterwegs
  const [mode, setMode] = useState(recognitionSupported() ? "auto" : "text"); // auto | ptt | text
  const [phase, setPhase] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [line, setLine] = useState(null); // {speaker, text}
  const [spokenTo, setSpokenTo] = useState(0);
  const [pulse, setPulse] = useState(0);
  const [mood, setMood] = useState({ speaker: 0, value: "neutral" });
  const [nods, setNods] = useState([0, 0]);
  const [answer, setAnswer] = useState({ final: "", interim: "" });
  const [typed, setTyped] = useState("");
  const [error, setError] = useState("");
  const [pttDown, setPttDown] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [stage, setStage] = useState({ state: "loading", progress: 0 }); // 3D-Avatare: loading | ready | failed
  const stageRef = useRef(null);
  const [tts, setTts] = useState({ state: "off", progress: 0 }); // HeadTTS (nur Englisch): off | loading | ready | failed
  const engineRef = useRef("speech"); // speech = Chrome-Stimme, headtts = Kokoro im Browser
  const slowRef = useRef(0);
  const [showSettings, setShowSettings] = useState(false);
  const [timing, setTiming] = useState(null); // letzte Latenzmessung
  const [timings, setTimings] = useState([]);
  const [reportRun, setReportRun] = useState(null); // Live-Schritte des Bewertungs-Agenten

  const statusRef = useRef(status);
  const elapsedRef = useRef(0);
  const voicesRef = useRef([]);
  const queueRef = useRef(null);
  const recRef = useRef(null);
  const modeRef = useRef(mode);
  const settingsRef = useRef(settings);
  const submittingRef = useRef(false);
  const pendingRef = useRef(Promise.resolve()); // läuft noch ein Stream?
  const lastDoneRef = useRef(false);
  const lastAckRef = useRef("");
  const lastSpeakerRef = useRef(0);
  const turnRef = useRef(0); // Token: verwirft Sätze eines unterbrochenen Beitrags
  const voiceWatchRef = useRef(null);
  const ivRef = useRef(null);
  const lineRef = useRef(null);
  statusRef.current = status;
  modeRef.current = mode;
  settingsRef.current = settings;
  ivRef.current = iv;

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    api.get(`/api/interviews/${id}`).then((d) => {
      setIv(d);
      loadVoices().then(() => {
        voicesRef.current = pickVoices(d.language, d.plan.interviewers || []);
      });
    }).catch((e) => setError(e.message));
    return () => {
      queueRef.current?.cancel();
    stageRef.current?.stopAll();
      recRef.current?.stop();
      voiceWatchRef.current?.();
    };
  }, [id]);

  // Timer läuft nur, während das Gespräch aktiv ist
  useEffect(() => {
    if (!["speaking", "listening"].includes(status)) return;
    const t = setInterval(() => {
      elapsedRef.current += 1;
      setElapsed(elapsedRef.current);
    }, 1000);
    return () => clearInterval(t);
  }, [status]);

  useEffect(() => {
    if (stage.state !== "loading" || !settings.room3d) return undefined;
    const t = setTimeout(() => setStage((s) => (s.state === "loading" ? { state: "failed", progress: 0 } : s)), 45000);
    return () => clearTimeout(t);
  }, [stage.state, settings.room3d]);

  // Englisch im 3D-Raum: Kokoro-Stimme (HeadTTS) laden, Bestätigungen + Eröffnung vorab als Audio erzeugen
  useEffect(() => {
    if (stage.state !== "ready" || iv?.language !== "en" || !settings.headtts || !settings.room3d || tts.state !== "off") return undefined;
    let dead = false;
    setTts({ state: "loading", progress: 0 });
    const timeout = setTimeout(() => !dead && setTts((t) => (t.state === "loading" ? { state: "failed", progress: 0 } : t)), 240000);
    (async () => {
      try {
        await loadHeadTTS({ audioCtx: stageRef.current?.getHead(0)?.audioCtx, onProgress: (v) => !dead && setTts({ state: "loading", progress: v }) });
        const speed = settingsRef.current.rate;
        const people = iv.plan?.interviewers || [];
        for (const p of people) await warmup(ACKS.en, { voice: VOICES[p.gender === "f" ? "f" : "m"], speed });
        for (const o of iv.plan?.opening || []) {
          const g = people[o.speaker]?.gender === "f" ? "f" : "m";
          const sentences = o.text.match(/[^.!?]+[.!?]+["”]?\s*/g)?.map((s) => s.trim()) || [];
          await warmup([o.text, ...sentences], { voice: VOICES[g], speed });
        }
        if (dead) return;
        engineRef.current = "headtts";
        setTts({ state: "ready", progress: 1 });
      } catch (e) {
        console.warn("HeadTTS nicht verfügbar, nutze Chrome-Stimme:", e);
        if (!dead) setTts({ state: "failed", progress: 0 });
      }
    })();
    return () => {
      dead = true;
      clearTimeout(timeout);
    };
  }, [stage.state, iv, settings.headtts, settings.room3d]); // eslint-disable-line react-hooks/exhaustive-deps

  const plan = iv?.plan;
  const interviewers = plan?.interviewers || [];

  // ---------------------------------------------------------------- Sprachausgabe
  const stopVoiceWatch = () => {
    voiceWatchRef.current?.();
    voiceWatchRef.current = null;
  };

  /** Neue Warteschlange für einen Interviewer-Beitrag. */
  const newQueue = () => {
    queueRef.current?.cancel();
    stageRef.current?.stopAll();
    const q = engineRef.current === "headtts"
      ? createHeadQueue({
          getHead: (i) => stageRef.current?.getHead(i),
          getHeads: () => stageRef.current?.getHeads() || [],
          speed: settingsRef.current.rate,
          // Schutz: Kokoro auf diesem Rechner zu langsam -> ab dem nächsten Beitrag Chrome-Stimme
          onSynthTime: (ms) => {
            if (ms > 4000) slowRef.current += 1;
            if (slowRef.current >= 2 && engineRef.current === "headtts") {
              engineRef.current = "speech";
              setTts({ state: "slow", progress: 1 });
            }
          },
        })
      : createSpeechQueue({ rate: settingsRef.current.rate, language: ivRef.current?.language });
    queueRef.current = q;
    return q;
  };

  /** Satz anhängen; der Untertitel wächst mit, der Mund folgt den Wortgrenzen. */
  const say = (q, token, speaker, text, onStart) => {
    const person = ivRef.current?.plan?.interviewers?.[speaker] || {};
    const l = lineRef.current;
    const prev = l && l.speaker === speaker && l.token === token ? l.text : "";
    const base = prev ? prev.length + 1 : 0;
    const next = { speaker, token, text: prev ? `${prev} ${text}` : text };
    lineRef.current = next;
    setLine(next);
    q.add(text, {
      speaker,
      voice: voicesRef.current[speaker],
      gender: person.gender,
      onStart: () => {
        if (turnRef.current !== token) return;
        setTalking(true);
        setSpokenTo(base);
        if (engineRef.current !== "headtts") stageRef.current?.speak(speaker, text, settingsRef.current.rate);
        onStart?.();
      },
      onBoundary: (i) => {
        if (turnRef.current !== token) return;
        setSpokenTo(base + i);
        setPulse((p) => p + 1);
      },
      onEnd: () => {
        if (turnRef.current !== token) return;
        setTalking(false);
        setSpokenTo(base + text.length);
        if (engineRef.current !== "headtts") stageRef.current?.stop(speaker);
      },
    });
  };

  // ---------------------------------------------------------------- Ablauf
  const finish = useCallback(async () => {
    turnRef.current += 1;
    queueRef.current?.cancel();
    stageRef.current?.stopAll();
    recRef.current?.stop();
    stopVoiceWatch();
    setStatus("finishing");
    setTalking(false);
    try {
      await pendingRef.current;
      const rid = newRunId();
      setReportRun(rid);
      const res = await api.post(`/api/interviews/${id}/finish`, { elapsed_s: elapsedRef.current, run_id: rid });
      navigate(res.status === "finished" ? `/interview/${id}/bericht` : `/interview/${id}`);
    } catch (e) {
      setError(e.message);
      setStatus("paused");
    }
  }, [id, navigate]);

  const startListening = useCallback(() => {
    if (["paused", "finishing"].includes(statusRef.current)) return;
    stopVoiceWatch();
    setTalking(false);
    statusRef.current = "listening";
    setStatus("listening");
    setAnswer({ final: "", interim: "" });
    if (modeRef.current === "text") return;
    recRef.current?.stop();
    recRef.current = createRecognizer({
      language: ivRef.current?.language || "de",
      silenceMs: modeRef.current === "auto" ? settingsRef.current.silenceMs : 0,
      onText: (final, interim) => {
        setAnswer({ final, interim });
      },
      onSilence: () => {
        if (modeRef.current === "auto" && statusRef.current === "listening") submitRef.current(recRef.current?.text(), recRef.current?.lastHeardAt());
      },
      onError: (msg) => setError(msg),
    });
    if (modeRef.current === "auto") recRef.current?.start();
  }, []);

  /** Unterbrechen: Interviewer verstummt sofort, Kandidat ist dran. Der Stream läuft im Hintergrund zu Ende. */
  const interrupt = useCallback(() => {
    if (statusRef.current !== "speaking") return;
    turnRef.current += 1;
    queueRef.current?.cancel();
    stageRef.current?.stopAll();
    setSpokenTo(1e9);
    if (lastDoneRef.current) finish();
    else startListening();
  }, [finish, startListening]);

  /** Mikrofon während der Sprachausgabe überwachen (nur mit Headset sinnvoll). */
  const armInterrupt = () => {
    if (!settingsRef.current.interrupt || modeRef.current !== "auto" || voiceWatchRef.current) return;
    voiceWatchRef.current = () => {}; // Platzhalter gegen Doppelstart
    watchVoice({ onVoice: () => interrupt() })
      .then((stop) => {
        if (statusRef.current === "speaking") voiceWatchRef.current = stop;
        else stop();
      })
      .catch(() => {
        voiceWatchRef.current = null;
      });
  };

  /** Eröffnungsbeitrag (vorab erzeugt) oder Text-Fallback: ganzer Text auf einmal. */
  const playTurn = useCallback((res) => {
    const t = res.turn;
    const token = ++turnRef.current;
    lastDoneRef.current = res.done;
    lastSpeakerRef.current = t.speaker;
    setPhase(res.phase);
    lineRef.current = null;
    setLine(null);
    setSpokenTo(0);
    statusRef.current = "speaking";
    setStatus("speaking");
    const q = newQueue();
    say(q, token, t.speaker, t.text);
    armInterrupt();
    q.close(() => {
      if (turnRef.current !== token || statusRef.current === "paused") return;
      if (res.done) finish();
      else startListening();
    });
  }, [finish, startListening]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = useCallback(async (text, heardAt) => {
    if (submittingRef.current) return;
    const clean = (text || "").trim();
    const submitAt = performance.now();
    recRef.current?.stop();
    if (!clean) {
      if (modeRef.current === "auto" && statusRef.current === "listening") recRef.current?.start();
      return;
    }
    submittingRef.current = true;
    await pendingRef.current; // falls ein unterbrochener Beitrag noch gespeichert wird

    const lang = ivRef.current?.language === "en" ? "en" : "de";
    const token = ++turnRef.current;
    const speaker = lastSpeakerRef.current;
    const m = { heard: heardAt || submitAt, submit: submitAt, ack: null, first: null, firstRecv: null };
    setAnswer({ final: clean, interim: "" });
    setTyped("");
    lineRef.current = null;
    setLine(null);
    setSpokenTo(0);
    statusRef.current = "speaking";
    setStatus("speaking");
    setWaiting(true);
    setMood({ speaker, value: "neutral" });

    // 1) Sofort hörbare Reaktion
    const q = newQueue();
    const pool = ACKS[lang].filter((a) => a !== lastAckRef.current);
    const ack = pool[Math.floor(Math.random() * pool.length)];
    lastAckRef.current = ack;
    say(q, token, speaker, ack, () => {
      m.ack = performance.now();
    });
    armInterrupt();

    // 2) Eigentliche Antwort satzweise streamen
    const report = () => {
      const t = {
        silence: Math.round(m.submit - m.heard),
        ack: m.ack ? Math.round(m.ack - m.heard) : null,
        llm: m.firstRecv ? Math.round(m.firstRecv - m.submit) : null,
        first: m.first ? Math.round(m.first - m.heard) : null,
      };
      setTiming(t);
      setTimings((all) => [...all.slice(-19), t]);
    };
    let done = false;
    let finished;
    pendingRef.current = new Promise((r) => (finished = r));
    try {
      const resp = await fetch(`/api/interviews/${id}/answer_stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: clean, elapsed_s: elapsedRef.current }),
      });
      if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).detail || `Fehler ${resp.status}`);
      const reader = resp.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let sp = speaker;
      for (;;) {
        const { value, done: eof } = await reader.read();
        if (eof) break;
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const raw = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!raw) continue;
          const ev = JSON.parse(raw);
          if (ev.type === "meta") {
            sp = ev.speaker;
            lastSpeakerRef.current = sp;
            setPhase(ev.phase);
            if (turnRef.current === token) {
              setMood({ speaker: sp, value: ev.reaction, t: Date.now() });
              // Panel: die andere Person nickt mit, wenn die Antwort gut war
              if (ev.reaction === "positiv") setNods((n) => n.map((x) => x + 1));
            }
          } else if (ev.type === "sentence") {
            if (!m.firstRecv) m.firstRecv = performance.now();
            if (turnRef.current === token) {
              const first = !m.firstQueued;
              m.firstQueued = true;
              say(q, token, sp, ev.text, first ? () => { m.first = performance.now(); report(); } : undefined);
            }
          } else if (ev.type === "end") {
            done = ev.done;
            lastDoneRef.current = ev.done;
            setPhase(ev.phase);
          } else if (ev.type === "error") {
            throw new Error(ev.message);
          }
        }
      }
      setWaiting(false);
      if (turnRef.current === token) {
        q.close(() => {
          if (turnRef.current !== token || statusRef.current === "paused") return;
          if (!m.first) report();
          if (done) finish();
          else startListening();
        });
      }
    } catch (e) {
      setWaiting(false);
      setError(`${e.message} – bitte Antwort nochmal senden.`);
      if (turnRef.current === token) {
        q.close(() => startListening());
      }
    } finally {
      submittingRef.current = false;
      finished();
    }
  }, [id, finish, startListening]); // eslint-disable-line react-hooks/exhaustive-deps
  const submitRef = useRef(submit);
  submitRef.current = submit;

  const start = async () => {
    setError("");
    setWaiting(true);
    try {
      // Mikrofon-Freigabe früh anfragen, damit der Dialog nicht mitten im Gespräch kommt
      if (mode !== "text") await navigator.mediaDevices?.getUserMedia({ audio: true }).then((s) => s.getTracks().forEach((x) => x.stop()));
    } catch {
      setError("Kein Mikrofon-Zugriff – du kannst per Textfeld antworten.");
      setMode("text");
    }
    try {
      const res = await api.post(`/api/interviews/${id}/start`);
      setWaiting(false);
      stageRef.current?.greet(); // Interviewer schaut auf und grüsst
      playTurn(res);
    } catch (e) {
      setWaiting(false);
      setError(e.message);
      setStatus("intro");
    }
  };

  const submitTyped = () => {
    if (!typed.trim()) return;
    if (statusRef.current === "speaking") {
      turnRef.current += 1;
      queueRef.current?.cancel();
    stageRef.current?.stopAll();
      statusRef.current = "listening";
    }
    if (statusRef.current === "listening") submit(typed);
  };

  const pause = () => {
    turnRef.current += 1;
    queueRef.current?.cancel();
    stageRef.current?.stopAll();
    recRef.current?.stop();
    stopVoiceWatch();
    setTalking(false);
    setSpokenTo(1e9);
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
  const pttStop = useCallback(() => {
    setPttDown(false);
    const heard = recRef.current?.lastHeardAt();
    recRef.current?.stop(); // letzte Wörter kommen erst kurz nach dem Stopp
    setTimeout(() => submit(recRef.current?.text(), heard), 400);
  }, [submit]);

  useEffect(() => {
    if (mode !== "ptt") return;
    const down = (e) => {
      if (e.code !== "Space" || e.repeat || e.target.tagName === "INPUT") return;
      e.preventDefault();
      if (statusRef.current === "speaking") interrupt();
      if (statusRef.current === "listening" && !pttDown) {
        setPttDown(true);
        recRef.current?.start();
      }
    };
    const up = (e) => {
      if (e.code !== "Space" || e.target.tagName === "INPUT") return;
      e.preventDefault();
      if (pttDown) pttStop();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [mode, pttDown, pttStop, interrupt]);

  if (!iv) return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 text-slate-400">{error || "Lade …"}</div>;

  const phases = plan.phases || [];
  const speakerIdx = line?.speaker ?? lastSpeakerRef.current ?? phases[phase]?.lead ?? 0;
  const total = plan.total_minutes * 60;
  const thinking = status === "speaking" && waiting && !talking;
  const lineText = line?.text || "";
  const avg = (k) => {
    const v = timings.map((t) => t[k]).filter((x) => x != null);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };

  const use3d = settings.room3d && stage.state !== "failed";
  const avatarState = (i) => {
    if (status === "speaking") {
      if (i === speakerIdx) return talking ? "speaking" : waiting ? "thinking" : "listening";
      return "listening"; // Panel-Partner hört zu
    }
    if (status === "listening") return "listening";
    return "idle";
  };
  const lookAt = (i) => {
    if (interviewers.length < 2 || status !== "speaking" || i === speakerIdx) return 0;
    return speakerIdx > i ? 1 : -1; // zur sprechenden Person schauen
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white">
      {/* Kopfzeile: Firma, Phasen, Timer, Steuerung */}
      <header className="relative z-20 flex items-center gap-6 border-b border-white/10 bg-black/30 px-8 py-4 backdrop-blur-md">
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
        <div className="relative flex gap-2">
          <button
            onClick={() => setShowSettings((v) => !v)}
            title="Einstellungen"
            className={`flex items-center rounded-lg px-2.5 py-2 text-sm hover:bg-white/20 ${showSettings ? "bg-white/20" : "bg-white/10"}`}
          >
            <Settings2 size={15} />
          </button>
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
          {showSettings && <SettingsPanel settings={settings} setSettings={setSettings} />}
        </div>
      </header>

      {/* Bühne */}
      <main className={`relative flex flex-1 flex-col items-center gap-10 px-8 ${use3d ? "justify-end pb-6" : "justify-center"}`}>
        {use3d && (
          <Stage3D
            ref={stageRef}
            interviewers={interviewers}
            language={iv.language}
            states={interviewers.map((_, i) => avatarState(i))}
            moodState={mood}
            nods={nods}
            speakerIdx={speakerIdx}
            intro
            onProgress={(v) => setStage((s) => ({ ...s, progress: v }))}
            onReady={() => setStage({ state: "ready", progress: 1 })}
            onFail={() => setStage({ state: "failed", progress: 0 })}
          />
        )}
        {!use3d && <div className="flex items-end justify-center gap-16">
          {interviewers.map((p, i) => (
            <Avatar
              key={i}
              gender={p.gender}
              name={p.name}
              role={p.role}
              speaking={talking && speakerIdx === i}
              state={avatarState(i)}
              mood={mood.speaker === i || interviewers.length === 1 ? mood.value : "neutral"}
              lookAt={lookAt(i)}
              nod={i === speakerIdx ? 0 : nods[i] || 0}
              pulse={speakerIdx === i ? pulse : 0}
              active={interviewers.length === 1 || speakerIdx === i}
              size={interviewers.length > 1 ? 220 : 260}
            />
          ))}
        </div>}

        {/* Untertitel */}
        <div className={`relative z-10 min-h-[96px] w-full max-w-3xl text-center ${use3d && status !== "intro" ? "rounded-2xl bg-black/45 px-7 py-4 backdrop-blur-md" : ""} ${use3d && status === "intro" ? "rounded-2xl bg-black/40 px-8 py-6 backdrop-blur-md" : ""}`}>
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
              {tts.state === "loading" && (
                <p className="text-sm text-slate-400">
                  Kokoro-Stimme wird geladen (einmalig, danach im Browser gespeichert) … <span className="font-mono">{Math.round(tts.progress * 100)} %</span>
                </p>
              )}
              {tts.state === "failed" && <p className="text-xs text-amber-300">Kokoro-Stimme nicht verfügbar – es spricht die Chrome-Stimme.</p>}
              {use3d && stage.state === "loading" && (
                <p className="text-sm text-slate-400">
                  3D-Raum und Avatare werden geladen … <span className="font-mono">{Math.round(stage.progress * 100)} %</span>
                </p>
              )}
              <button
                onClick={start}
                disabled={waiting || (use3d && stage.state === "loading") || tts.state === "loading"}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-8 py-3 text-base font-semibold shadow-lg shadow-indigo-500/30 hover:bg-indigo-400 disabled:opacity-60"
              >
                {waiting && <Loader2 size={16} className="animate-spin" />} Interview starten
              </button>
            </div>
          ) : line ? (
            <>
              <div className="mb-2 text-xs tracking-wider text-indigo-300 uppercase">{interviewers[line.speaker]?.name}</div>
              <p className="text-xl leading-relaxed">
                <span className="text-white">{lineText.slice(0, spokenTo)}</span>
                <span className="text-slate-500">{lineText.slice(spokenTo)}</span>
                {thinking && <span className="ml-1 inline-block animate-pulse text-slate-500">…</span>}
              </p>
            </>
          ) : (
            status !== "listening" && <Loader2 className="mx-auto animate-spin text-slate-500" />
          )}
        </div>
      </main>

      {/* Kandidaten-Bereich */}
      {status !== "intro" && (
        <footer className="relative z-20 border-t border-white/10 bg-black/40 px-8 py-5 backdrop-blur-md">
          <div className="mx-auto flex max-w-4xl items-center gap-5">
            <div className="flex w-56 shrink-0 items-center gap-3 text-sm">
              {status === "listening" && (
                <>
                  {mode !== "text" ? (
                    <MicWave />
                  ) : (
                    <span className="relative flex h-3 w-3">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                      <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400" />
                    </span>
                  )}
                  <span className="text-emerald-300">
                    {mode === "auto" ? "Sie sind dran – sprechen Sie" : mode === "ptt" ? (pttDown ? "Aufnahme läuft …" : "Leertaste halten zum Sprechen") : "Antwort eintippen"}
                  </span>
                </>
              )}
              {status === "speaking" && (
                <span className="flex items-center gap-2 text-slate-400">
                  {thinking ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> denkt nach …
                    </>
                  ) : (
                    "Interviewer spricht …"
                  )}
                  <button onClick={interrupt} className="rounded-md bg-white/10 px-2 py-0.5 text-xs text-slate-200 hover:bg-white/20">
                    Unterbrechen
                  </button>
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
                  if (mode === "ptt" && pttDown) pttStop();
                }}
                onClick={() => {
                  if (mode === "auto" && status === "listening") submit(recRef.current?.text() || answer.final, recRef.current?.lastHeardAt());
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

      {settings.webcam && !["intro", "finishing"].includes(status) && <SelfView />}

      {tts.state === "slow" && status !== "intro" && (
        <div className="fixed top-20 left-1/2 z-30 -translate-x-1/2 rounded-full bg-amber-500/20 px-4 py-1.5 text-xs text-amber-200 backdrop-blur">
          Kokoro-Stimme ist auf diesem Rechner zu langsam – ab jetzt spricht die Chrome-Stimme.
        </div>
      )}

      {/* Bericht wird erstellt: Live-Schritte des Bewertungs-Agenten */}
      {status === "finishing" && reportRun && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/80 p-6 backdrop-blur-sm">
          <AgentRun runId={reportRun} size="large" dark collapse={false} title="Bewertungs-Agent schreibt den Bericht" className="w-full max-w-xl" />
        </div>
      )}

      {/* Debug: Latenz vom Ende der Antwort bis zur hörbaren Reaktion */}
      {settings.debug && (
        <div className="fixed top-24 left-6 w-64 rounded-xl border border-white/10 bg-black/70 p-3 font-mono text-[11px] text-slate-300 backdrop-blur">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-white">
            <Gauge size={13} /> Latenz (ms) · Ziel ≤ 1500
          </div>
          {timing ? (
            <table className="w-full">
              <tbody>
                {[
                  ["Sprechpause erkannt", timing.silence, avg("silence")],
                  ["Reaktion hörbar", timing.ack, avg("ack")],
                  ["Gemini 1. Satz da", timing.llm, avg("llm")],
                  ["1. Satz hörbar", timing.first, avg("first")],
                ].map(([label, v, a]) => (
                  <tr key={label}>
                    <td className="py-0.5 text-slate-400">{label}</td>
                    <td className={`text-right ${label === "Reaktion hörbar" && v != null ? (v <= 1500 ? "text-emerald-400" : "text-amber-400") : "text-white"}`}>{v ?? "–"}</td>
                    <td className="pl-2 text-right text-slate-500">ø {a ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-slate-500">Noch keine Messung – erste Antwort geben.</div>
          )}
          <div className="mt-2 text-[10px] leading-snug text-slate-500">gemessen ab dem letzten erkannten Wort · {timings.length} Runden</div>
        </div>
      )}
    </div>
  );
}

function SettingsPanel({ settings, setSettings }) {
  const set = (k, v) => setSettings((s) => ({ ...s, [k]: v }));
  return (
    <div className="absolute top-12 right-0 z-10 w-80 space-y-4 rounded-xl border border-white/10 bg-slate-900/95 p-4 text-sm shadow-2xl backdrop-blur">
      <label className="block">
        <div className="mb-1 flex justify-between text-slate-300">
          <span>Sprechtempo</span>
          <span className="font-mono text-white">{settings.rate.toFixed(2)}×</span>
        </div>
        <input type="range" min="0.9" max="1.3" step="0.01" value={settings.rate} onChange={(e) => set("rate", Number(e.target.value))} className="w-full accent-indigo-400" />
        <div className="mt-0.5 text-[11px] text-slate-500">gilt ab dem nächsten Satz</div>
      </label>
      <label className="block">
        <div className="mb-1 flex justify-between text-slate-300">
          <span>Sprechpause bis „fertig“</span>
          <span className="font-mono text-white">{settings.silenceMs} ms</span>
        </div>
        <input type="range" min="500" max="2500" step="50" value={settings.silenceMs} onChange={(e) => set("silenceMs", Number(e.target.value))} className="w-full accent-indigo-400" />
        <div className="mt-0.5 text-[11px] text-slate-500">nur Modus „Automatisch“ · kürzer = schneller, aber Gefahr, mitten im Gedanken abzuschicken</div>
      </label>
      <label className="flex items-start gap-2.5">
        <input type="checkbox" checked={settings.interrupt} onChange={(e) => set("interrupt", e.target.checked)} className="mt-0.5 accent-indigo-400" />
        <span>
          <span className="text-slate-200">Unterbrechen durch Sprechen</span>
          <span className="block text-[11px] text-slate-500">Interviewer verstummt, sobald Sie reden. Nur mit Headset – über Lautsprecher hört das Mikrofon die Stimme selbst.</span>
        </span>
      </label>
      <label className="flex items-start gap-2.5">
        <input type="checkbox" checked={settings.room3d} onChange={(e) => set("room3d", e.target.checked)} className="mt-0.5 accent-indigo-400" />
        <span>
          <span className="text-slate-200">3D-Raum mit Avataren</span>
          <span className="block text-[11px] text-slate-500">Aus = schlanker 2D-Avatar (schwächere Laptops). Wirkt nach Neuladen der Seite.</span>
        </span>
      </label>
      <label className="flex items-start gap-2.5">
        <input type="checkbox" checked={settings.headtts} onChange={(e) => set("headtts", e.target.checked)} className="mt-0.5 accent-indigo-400" />
        <span>
          <span className="text-slate-200">Englisch: Kokoro-Stimme (HeadTTS)</span>
          <span className="block text-[11px] text-slate-500">Neuronale Stimme im Browser mit exaktem Lip-Sync. Lädt einmalig ca. 330 MB, braucht 3D-Raum. Wirkt nach Neuladen.</span>
        </span>
      </label>
      <label className="flex items-center gap-2.5">
        <input type="checkbox" checked={settings.webcam} onChange={(e) => set("webcam", e.target.checked)} className="accent-indigo-400" />
        <span className="text-slate-200">Eigene Kamera einblenden (Bild-im-Bild)</span>
      </label>
      <label className="flex items-center gap-2.5">
        <input type="checkbox" checked={settings.debug} onChange={(e) => set("debug", e.target.checked)} className="accent-indigo-400" />
        <span className="text-slate-200">Debug: Latenz anzeigen</span>
      </label>
    </div>
  );
}

/** Wellenform des eigenen Mikrofons, während man spricht. */
function MicWave() {
  const ref = useRef(null);
  useEffect(() => {
    let raf;
    let ctx;
    let stream;
    let stopped = false;
    navigator.mediaDevices?.getUserMedia({ audio: true }).then((s) => {
      if (stopped) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      ctx.createMediaStreamSource(s).connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      const cv = ref.current;
      const g = cv.getContext("2d");
      const draw = () => {
        an.getByteFrequencyData(data);
        g.clearRect(0, 0, cv.width, cv.height);
        const bars = 14;
        for (let i = 0; i < bars; i++) {
          const v = data[2 + i * 3] / 255;
          const h = Math.max(3, v * cv.height);
          g.fillStyle = `rgba(52,211,153,${0.45 + v * 0.55})`;
          g.fillRect(i * 4, (cv.height - h) / 2, 2.5, h);
        }
        raf = requestAnimationFrame(draw);
      };
      draw();
    }).catch(() => {});
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      ctx?.close();
    };
  }, []);
  return <canvas ref={ref} width={56} height={22} className="shrink-0" aria-hidden />;
}

/** Eigene Webcam unten rechts – wie bei Zoom. */
function SelfView() {
  const ref = useRef(null);
  const [ok, setOk] = useState(true);
  useEffect(() => {
    let stream;
    let stopped = false;
    navigator.mediaDevices?.getUserMedia({ video: { width: 320, height: 240 } }).then((s) => {
      if (stopped) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      if (ref.current) ref.current.srcObject = s;
    }).catch(() => setOk(false));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  if (!ok) return null;
  return (
    <div className="fixed right-6 bottom-28 z-30 w-52 overflow-hidden rounded-xl border border-white/15 bg-black shadow-2xl">
      <video ref={ref} autoPlay muted playsInline className="aspect-[4/3] w-full -scale-x-100 object-cover" />
      <div className="absolute bottom-1.5 left-2 text-[11px] font-medium text-white/80 drop-shadow">Sie</div>
    </div>
  );
}
