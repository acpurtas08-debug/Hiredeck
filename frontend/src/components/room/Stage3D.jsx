// Bühne des 3D-Interview-Raums: Meetingraum (R3F) + TalkingHead-Avatare mit Körpersprache.
// Steuerung von aussen über ref: speak(i, text, rate), stop(i), stopAll(), greet().
import { forwardRef, lazy, Suspense, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createHead, disposeHead, gesture, lookAtPoint, mood, speakSentence, stopSpeaking } from "../../lib/talking.js";

const MeetingRoom3D = lazy(() => import("./MeetingRoom3D.jsx"));

const Stage3D = forwardRef(function Stage3D(
  { interviewers, language = "de", states = [], moodState, nods = [], speakerIdx = 0, intro, onProgress, onReady, onFail },
  ref,
) {
  const nodes = useRef([]);
  const heads = useRef([]);
  const [loaded, setLoaded] = useState(false);
  const panel = interviewers.length > 1;
  const cb = useRef({ onProgress, onReady, onFail });
  cb.current = { onProgress, onReady, onFail };

  // Avatare laden
  useEffect(() => {
    let cancelled = false;
    const prog = interviewers.map(() => 0);
    (async () => {
      try {
        const hs = await Promise.all(
          interviewers.map((p, i) =>
            createHead(nodes.current[i], {
              gender: p.gender === "f" ? "f" : "m",
              language,
              onProgress: (v) => {
                prog[i] = v;
                cb.current.onProgress?.(prog.reduce((a, b) => a + b, 0) / prog.length);
              },
            }),
          ),
        );
        if (cancelled) return hs.forEach(disposeHead);
        heads.current = hs;
        setLoaded(true);
        cb.current.onReady?.();
      } catch (e) {
        console.warn("3D-Avatare nicht verfügbar:", e);
        if (!cancelled) cb.current.onFail?.(e);
      }
    })();
    return () => {
      cancelled = true;
      heads.current.forEach(disposeHead);
      heads.current = [];
    };
  }, [interviewers, language]);

  const rectOf = (i) => nodes.current[i]?.getBoundingClientRect();

  useImperativeHandle(ref, () => ({
    speak: (i, text, rate) => speakSentence(heads.current[i], text, { rate, language }),
    stop: (i) => stopSpeaking(heads.current[i]),
    stopAll: () => heads.current.forEach(stopSpeaking),
    getHead: (i) => heads.current[i],
    getHeads: () => heads.current,
    greet: () =>
      heads.current.forEach((h, i) => {
        h?.lookAtCamera(900);
        setTimeout(() => gesture(h, "handup", 1.6), 300 + i * 450);
      }),
  }));

  // Körpersprache je Zustand: Zuhören (Nicken, Notizen), Nachdenken (Blick zur Seite), Panel-Blick
  useEffect(() => {
    if (!loaded) return undefined;
    const timers = [];
    states.forEach((st, i) => {
      const h = heads.current[i];
      const r = rectOf(i);
      if (!h || !r) return;
      if (st === "thinking") {
        lookAtPoint(h, r.left + r.width * 1.1, r.top + r.height * 0.05, 900); // kurz zur Seite nach oben
      } else if (st === "listening") {
        const other = panel && speakerIdx !== i && states[speakerIdx] === "speaking" ? rectOf(speakerIdx) : null;
        const tick = () => {
          const roll = Math.random();
          if (other) lookAtPoint(h, other.left + other.width / 2, other.top + other.height * 0.25, 1800); // zur sprechenden Person
          else if (roll < 0.22) lookAtPoint(h, r.left + r.width / 2, r.bottom + r.height * 0.6, 1400); // Notizen
          else if (roll < 0.55) gesture(h, "yes", 1.2); // zustimmendes Nicken
          else h.makeEyeContact?.(2500);
          timers.push(setTimeout(tick, 3500 + Math.random() * 4000));
        };
        timers.push(setTimeout(tick, 1200 + Math.random() * 1500));
      } else if (st === "speaking") {
        h.makeEyeContact?.(3000);
      }
    });
    return () => timers.forEach(clearTimeout);
  }, [states.join(","), speakerIdx, loaded, panel]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mimik nach Antwortqualität
  useEffect(() => {
    if (!loaded || !moodState) return undefined;
    const h = heads.current[moodState.speaker] || heads.current[0];
    if (moodState.value === "positiv") {
      mood(h, "happy");
      gesture(h, "yes", 1.4);
    } else if (moodState.value === "skeptisch") {
      gesture(h, "🤔", 2.2);
    }
    const t = setTimeout(() => mood(h, "neutral"), 4500);
    return () => clearTimeout(t);
  }, [moodState?.value, moodState?.speaker, moodState?.t, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // Panel-Partner nickt mit
  useEffect(() => {
    if (!loaded) return;
    nods.forEach((n, i) => n && i !== speakerIdx && gesture(heads.current[i], "yes", 1.2));
  }, [nods.join(","), loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  // sanfter Kameraschwenk zum Sprechenden (Panel)
  const focusX = panel ? (speakerIdx === 0 ? -1.15 : 1.15) : 0;
  const shift = panel ? (speakerIdx === 0 ? 3 : -3) : 0;

  return (
    <div className="absolute inset-0 overflow-hidden">
      <Suspense fallback={<div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,#3b2a4a,#0b0f1c_70%)]" />}>
        <MeetingRoom3D panel={panel} intro={intro} focusX={focusX} />
      </Suspense>
      <div
        className="absolute inset-x-0 bottom-[19%] flex h-[58%] items-end justify-center transition-transform duration-[1400ms] ease-out"
        style={{ transform: `translateX(${shift}%) scale(${intro && !loaded ? 0.94 : 1})` }}
      >
        {interviewers.map((p, i) => (
          <div
            key={i}
            ref={(el) => (nodes.current[i] = el)}
            className={`relative h-full overflow-hidden transition-opacity duration-1000 [&>canvas]:!absolute [&>canvas]:inset-0 [&>canvas]:!h-full [&>canvas]:!w-full ${loaded ? "opacity-100" : "opacity-0"}`}
            style={{ width: panel ? "min(32vw, 500px)" : "min(46vw, 620px)", marginLeft: panel && i > 0 ? "4vw" : 0 }}
          />
        ))}
      </div>
      {/* Tischkante vor den Avataren (Glas) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[17%] h-[5%] bg-gradient-to-b from-white/10 via-sky-200/10 to-transparent backdrop-blur-[1px]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[19%] bg-gradient-to-b from-[#120d0b]/40 to-[#07060a]" />
    </div>
  );
});

export default Stage3D;
