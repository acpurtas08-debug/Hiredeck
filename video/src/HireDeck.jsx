import React from "react";
// HireDeck – 70-Sekunden-Spot (Storyboard v2). Schnitte liegen auf einem 120-BPM-Raster (alle 15 Frames ein Beat).
import { AbsoluteFill, Audio, getStaticFiles, Img, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { AppClip, Backdrop, C, Chip, FONT, kf, Logo, MONO, Orb, Title } from "./ui.jsx";

export const FPS = 30;
export const TOTAL = 73 * FPS;
const s = (sec) => Math.round(sec * FPS);

// Zeitmarken im Interview-Clip (Sekunden) – nach der Aufnahme abgestimmt
const IV = { room: 0.5, greet: 4.6, answer: 60.2, reaction: 66, reportStart: 1.5 };

const SCENES = [
  { from: 0, dur: 5, el: <Hook /> },
  { from: 5, dur: 3, el: <Reveal /> },
  { from: 8, dur: 8, el: <Command /> },
  { from: 16, dur: 6, el: <RadarScene /> },
  { from: 22, dur: 6, el: <Application /> },
  { from: 28, dur: 5, el: <Pipeline /> },
  { from: 33, dur: 6, el: <Autofill /> },
  { from: 39, dur: 2, el: <PrepOverview /> },
  { from: 41, dur: 8, el: <PrepLive /> },
  { from: 49, dur: 3, el: <RoomOverview /> },
  { from: 52, dur: 4, el: <TwoAgents /> },
  { from: 56, dur: 4, el: <Reaction /> },
  { from: 60, dur: 5, el: <AgentsBehind /> },
  { from: 65, dur: 4, el: <Report /> },
  { from: 69, dur: 4, el: <Outro /> },
];

export function HireDeck() {
  const files = getStaticFiles().map((f) => f.name);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      {SCENES.map((sc, i) => (
        <Sequence key={i} from={s(sc.from)} durationInFrames={s(sc.dur)}>
          <Cut>{sc.el}</Cut>
        </Sequence>
      ))}
      {files.includes("music.mp3") && (
        <Audio src={staticFile("music.mp3")} volume={(f) => interpolate(f, [0, 10, s(49), s(50), s(55.5), s(56.5), TOTAL - 45, TOTAL], [0, 0.9, 0.9, 0.35, 0.35, 0.9, 0.9, 0], { extrapolateRight: "clamp" })} />
      )}
      {files.includes("clips/greeting.wav") && (
        <Sequence from={s(52.3)} durationInFrames={s(3.6)}>
          <Audio src={staticFile("clips/greeting.wav")} volume={1} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}

/** Schnitt-Effekt: kurzer Zoom-Einstieg + Lichtblitz am Szenenanfang. */
function Cut({ children }) {
  const f = useCurrentFrame();
  const flash = interpolate(f, [0, 4], [0.35, 0], { extrapolateRight: "clamp" });
  const z = interpolate(f, [0, 8], [1.04, 1], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ transform: `scale(${z})` }}>
      {children}
      <AbsoluteFill style={{ background: "white", opacity: flash, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- 0–5 s Hook
const PORTALS = [
  ["LinkedIn", "linkedin.com"], ["Indeed", "indeed.com"], ["StepStone", "stepstone.de"], ["jobs.ch", "jobs.ch"],
  ["eFinancialCareers", "efinancialcareers.com"], ["Glassdoor", "glassdoor.com"], ["jobup.ch", "jobup.ch"],
  ["karriere.at", "karriere.at"], ["Arbeitsagentur", "arbeitsagentur.de"],
];
function Hook() {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const phase = f < 50 ? 0 : f < 100 ? 1 : 2;
  const count = Math.round(interpolate(f, [50, 95], [0, 308], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <Backdrop glow={0.6}>
      {PORTALS.map(([name, dom], i) => {
        const t = spring({ frame: f - i * 4, fps, config: { damping: 12, stiffness: 140 } });
        const ang = (i / PORTALS.length) * Math.PI * 2 + f / 70;
        const rad = 420 + (i % 3) * 80;
        const x = 960 + Math.cos(ang) * rad * (phase === 2 ? 1.6 : 1);
        const y = 540 + Math.sin(ang) * rad * 0.62 * (phase === 2 ? 1.6 : 1);
        const blur = phase === 2 ? interpolate(f, [100, 130], [0, 6], { extrapolateRight: "clamp" }) : 0;
        return (
          <div key={name} style={{ position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) scale(${t}) rotate(${Math.sin(f / 9 + i) * 3}deg)`, filter: `blur(${blur}px)`, opacity: phase === 2 ? 0.5 : 0.92 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 22px", borderRadius: 16, background: "rgba(255,255,255,0.94)", boxShadow: "0 18px 50px rgba(0,0,0,0.45)", fontFamily: FONT, fontWeight: 700, fontSize: 26, color: C.ink }}>
              <Img src={`https://www.google.com/s2/favicons?domain=${dom}&sz=64`} style={{ width: 30, height: 30, borderRadius: 6 }} />
              {name}
            </div>
          </div>
        );
      })}
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "radial-gradient(ellipse 38% 22% at center, rgba(7,10,22,0.92), transparent)" }}>
        {phase === 0 && <BigText key="a" text="9 job portals." />}
        {phase === 1 && <BigText key="b" text={`${count} listings.`} mono />}
        {phase === 2 && <BigText key="c" text="Zero time." accent />}
      </div>
    </Backdrop>
  );
}
function BigText({ text, accent, mono }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = spring({ frame: f % 50, fps, config: { damping: 14, stiffness: 200 } });
  return (
    <div
      style={{
        fontFamily: mono ? MONO : FONT, fontWeight: 800, fontSize: 150, letterSpacing: "-0.04em", transform: `scale(${interpolate(t, [0, 1], [1.25, 1])})`, opacity: t,
        ...(accent ? { background: `linear-gradient(90deg, ${C.indigo}, ${C.cyan})`, WebkitBackgroundClip: "text", color: "transparent" } : { color: C.white }),
        textShadow: accent ? "none" : "0 10px 60px rgba(0,0,0,0.7)",
      }}
    >
      {text}
    </div>
  );
}

// ---------------------------------------------------------------- 5–8 s Reveal
function Reveal() {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const orbIn = spring({ frame: f, fps, config: { damping: 200 } });
  const logoIn = spring({ frame: f - 18, fps, config: { damping: 16 } });
  return (
    <Backdrop>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div style={{ transform: `scale(${orbIn}) translateY(-120px)`, opacity: orbIn }}>
          <Orb size={420} pulse={Math.max(0, 1 - Math.abs(f - 18) / 8)} />
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: 250 }}>
        <div style={{ transform: `scale(${interpolate(logoIn, [0, 1], [0.8, 1])})`, opacity: logoIn }}>
          <Logo />
        </div>
      </AbsoluteFill>
      <Title text="Your AI job search *co-pilot.*" at="bottom" size={46} delay={30} />
    </Backdrop>
  );
}

// ---------------------------------------------------------------- 8–16 s Command Center
function Command() {
  return (
    <Backdrop>
      <AppClip src="command" startFrom={2.4} rate={1.6} width={1400} zoom={[[0, 1, 50, 30], [70, 1.05, 70, 10], [150, 1.05, 50, 70], [185, 1.4, 50, 78], [240, 1.45, 50, 78]]} />
      <Title text="One scan. *Every* portal." at="top" size={58} delay={4} />
    </Backdrop>
  );
}

// ---------------------------------------------------------------- 16–22 s Stellen-Radar
function RadarScene() {
  return (
    <Backdrop>
      <AppClip src="radar" startFrom={1.4} rate={2.1} width={1400} zoom={[[0, 1.15, 50, 60], [70, 1.05, 50, 50], [120, 1, 50, 50], [180, 1.3, 55, 72]]} />
      <Title text="*AI-scored.* Ranked. Mapped." at="top" size={58} delay={4} />
    </Backdrop>
  );
}

// ---------------------------------------------------------------- 22–30 s Bewerbung
function Application() {
  const f = useCurrentFrame();
  return (
    <Backdrop>
      <AppClip src="application" startFrom={0.6} rate={3.2} width={1400} zoom={[[0, 1, 70, 30], [30, 1.25, 72, 30], [85, 1.3, 55, 45], [130, 1.3, 55, 45], [150, 1.45, 88, 62], [180, 1.45, 88, 62]]} />
      {f < 90 ? <Title key="a" text="Tailored cover letter *&* CV." at="top" size={58} delay={4} /> : <Title key="b" text="*Fact-checked.* Nothing invented." at="top" size={58} />}
    </Backdrop>
  );
}

// ---------------------------------------------------------------- Pipeline + Freigabe -> PDF/DOCX
function Pipeline() {
  const f = useCurrentFrame();
  return (
    <Backdrop>
      <AppClip src="pipeline" startFrom={0.4} rate={2.6} width={1400} zoom={[[0, 1.02, 50, 20], [45, 1.08, 50, 25], [60, 1, 60, 30], [78, 1.55, 99, 66], [102, 1.55, 99, 66], [114, 1.1, 50, 30], [150, 1.2, 50, 35]]} />
      {f < 55 ? <Title key="a" text="Every application. *One pipeline.*" at="top" size={58} delay={2} /> : <Title key="b" text="Approve. Get *PDF & Word.*" at="top" size={58} />}
    </Backdrop>
  );
}

// ---------------------------------------------------------------- Autofill
function Autofill() {
  const f = useCurrentFrame();
  const files = getStaticFiles().map((x) => x.name);
  const has = files.includes("clips/autofill.mp4");
  return (
    <Backdrop>
      {has ? (
        <AppClip src="autofill" startFrom={0.3} rate={1.6} width={1400} zoom={[[0, 1, 50, 40], [60, 1.15, 50, 40], [120, 1.1, 50, 60], [150, 1.8, 37, 93], [180, 1.9, 37, 95]]} />
      ) : (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", color: C.muted, fontFamily: FONT, fontSize: 32 }}>[Autofill-Clip folgt]</AbsoluteFill>
      )}
      <Title text="Auto-filled in *seconds.*" at="top" size={58} delay={4} />
      {f >= 100 && (
        <AbsoluteFill style={{ background: `rgba(7,10,22,${interpolate(f, [100, 112], [0, 0.74], { extrapolateRight: "clamp" })})`, backdropFilter: "blur(2px)" }}>
          <Title text="You just need to hit *submit.*" at="center" size={88} delay={102} />
        </AbsoluteFill>
      )}
    </Backdrop>
  );
}

// ---------------------------------------------------------------- 36–46 s Interview-Vorbereitung
function PrepOverview() {
  return (
    <Backdrop>
      <AppClip src="prep_overview" startFrom={1.2} rate={2.6} width={1400} zoom={[[0, 1.02, 50, 0], [60, 1.08, 50, 30]]} />
      <Title text="Interview *prep.*" at="top" size={58} delay={2} />
    </Backdrop>
  );
}
function PrepLive() {
  const f = useCurrentFrame();
  return (
    <Backdrop>
      <AppClip src="prep_live" startFrom={0.4} rate={5.2} width={1400} tilt={false} zoom={[[0, 1.25, 50, 35], [150, 1.35, 50, 55], [190, 1.05, 50, 30], [240, 1, 50, 50]]} />
      {f < 120 ? <Title key="a" text="Live web *research.*" at="top" size={58} delay={2} /> : <Title key="b" text="Every fact *sourced.*" at="top" size={58} />}
    </Backdrop>
  );
}

// ---------------------------------------------------------------- 46–57 s Live-Interview
function RoomOverview() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <AppClip src="interview" full startFrom={IV.room} rate={1} zoom={[[0, 1.45, 50, 22], [90, 1.25, 50, 28]]} />
      <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(7,10,22,0.55), transparent 30%, transparent 70%, rgba(7,10,22,0.6))" }} />
      <Title text="Live Interview *Simulation*" at="top" size={92} delay={6} />
      <div style={{ position: "absolute", inset: 0, background: C.bg, opacity: interpolate(f, [0, 12], [1, 0], { extrapolateRight: "clamp" }) }} />
    </AbsoluteFill>
  );
}
function TwoAgents() {
  return (
    <AbsoluteFill>
      <AppClip src="interview" full startFrom={IV.greet} rate={1} zoom={[[0, 1.05, 50, 45], [120, 1.12, 50, 40]]} />
      <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(7,10,22,0.5), transparent 28%)" }} />
      <Title text="*2* AI interviewers. Live." at="top" size={64} delay={2} />
      <Chip x={720} y={330} delay={14}>HR · Sarah Meier</Chip>
      <Chip x={1210} y={330} delay={20}>VP M&A · Marc Keller</Chip>
    </AbsoluteFill>
  );
}
function Reaction() {
  return (
    <AbsoluteFill>
      <AppClip src="interview" full startFrom={IV.answer} rate={1.6} zoom={[[0, 1.25, 50, 85], [45, 1.25, 50, 85], [70, 1.12, 50, 55], [120, 1.15, 50, 50]]} />
      <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(7,10,22,0.55), transparent 30%)" }} />
      <Title text="They *listen.* They *react.* They *follow up.*" at="top" size={56} delay={2} />
      <Chip x={1600} y={760} delay={40} accent>⚡ responds in 0.5 s</Chip>
    </AbsoluteFill>
  );
}
const AGENTS = [["Research", 360], ["Planner", 760], ["Interviewers", 1160], ["Evaluator", 1560]];
function AgentsBehind() {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <AppClip src="interview" full startFrom={IV.reaction} rate={1} zoom={[[0, 1.12, 50, 50]]} />
      <AbsoluteFill style={{ background: "rgba(7,10,22,0.78)", backdropFilter: "blur(6px)" }} />
      <Title text="*4 agents* working together" at="top" size={64} delay={0} />
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {AGENTS.slice(0, -1).map(([, x], i) => {
          const t = kf(f, [[14 + i * 20, 0], [30 + i * 20, 1]]);
          const nx = AGENTS[i + 1][1];
          return (
            <g key={i}>
              <line x1={x} y1={560} x2={nx} y2={560} stroke="rgba(255,255,255,0.15)" strokeWidth={4} />
              <line x1={x} y1={560} x2={x + (nx - x) * t} y2={560} stroke="url(#lg)" strokeWidth={4} />
              {t > 0 && t < 1 && <circle cx={x + (nx - x) * t} cy={560} r={10} fill={C.cyan} style={{ filter: "drop-shadow(0 0 12px #22D3EE)" }} />}
            </g>
          );
        })}
        <defs>
          <linearGradient id="lg"><stop offset="0%" stopColor={C.indigo} /><stop offset="100%" stopColor={C.cyan} /></linearGradient>
        </defs>
      </svg>
      {AGENTS.map(([name, x], i) => {
        const on = spring({ frame: f - i * 20, fps, config: { damping: 12, stiffness: 160 } });
        return (
          <div key={name} style={{ position: "absolute", left: x, top: 560, transform: `translate(-50%,-50%) scale(${on})`, textAlign: "center" }}>
            <div style={{ width: 120, height: 120, borderRadius: 60, margin: "0 auto", background: `linear-gradient(135deg, ${C.indigo}, ${C.cyan})`, boxShadow: `0 0 ${40 + 30 * Math.sin(f / 6 + i)}px rgba(34,211,238,0.55)`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT, fontWeight: 800, fontSize: 44, color: "white" }}>
              {i + 1}
            </div>
            <div style={{ marginTop: 22, fontFamily: FONT, fontWeight: 700, fontSize: 34, color: C.white }}>{name}</div>
          </div>
        );
      })}
      <Title text="Research · Planner · Interviewers · Evaluator" at="bottom" size={36} delay={70} />
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- 62–66 s Bericht
function Report() {
  return (
    <Backdrop>
      <AppClip src="report" startFrom={IV.reportStart} rate={2.2} width={1400} zoom={[[0, 1, 50, 30], [60, 1.15, 60, 35], [120, 1.25, 62, 40]]} />
      <Title text="Instant feedback. Get *better.*" at="top" size={58} delay={2} />
    </Backdrop>
  );
}

// ---------------------------------------------------------------- 66–70 s Abschluss
function Outro() {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logoIn = spring({ frame: f - 6, fps, config: { damping: 16 } });
  const dissolve = interpolate(f, [70, 110], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const fadeOut = interpolate(f, [100, 120], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <Backdrop>
      <AbsoluteFill style={{ opacity: fadeOut }}>
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: -170 }}>
          <Orb size={300} dissolve={dissolve} speed={2} />
        </AbsoluteFill>
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", top: 90 }}>
          <div style={{ transform: `scale(${interpolate(logoIn, [0, 1], [0.85, 1])})`, opacity: logoIn }}>
            <Logo scale={0.9} />
          </div>
        </AbsoluteFill>
        <Title text="Built at *HSG.* 100 % free. Runs locally." at="bottom" size={40} delay={14} sub="Gemini · React · Three.js · FastAPI · TalkingHead" />
      </AbsoluteFill>
    </Backdrop>
  );
}
