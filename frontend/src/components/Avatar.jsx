import { useEffect, useRef, useState } from "react";

// 2D-Avatar (SVG) mit "Körpersprache":
// - Mund über Wortgrenzen der Sprachausgabe + Oszillation
// - Blinzeln, Atmen, leichte Kopfbewegung im Ruhezustand
// - state: "speaking" | "listening" (Blickkontakt, gelegentlich Nicken, ab und zu "Notizen" = Blick nach unten)
//          | "thinking" (Blick zur Seite nach oben) | "idle"
// - mood: Reaktion auf die letzte Antwort – "positiv" (Lächeln + Nicken), "skeptisch" (Braue hoch, flacher Mund)
// - lookAt: -1 links, 0 Kamera, 1 rechts (Panel: zur sprechenden Person schauen)
// - nod: jede Änderung löst ein Nicken aus
const LOOKS = {
  f: { skin: "#f1c7a6", hair: "#4a2f22", suit: "#1e3a5f", shirt: "#f8fafc", accent: "#c084fc" },
  m: { skin: "#e8b894", hair: "#2b2b2f", suit: "#334155", shirt: "#e2e8f0", accent: "#38bdf8" },
};

const lerp = (a, b, k) => a + (b - a) * k;

export default function Avatar({
  gender = "m", speaking, pulse, name, role, active = true, size = 260,
  state = speaking ? "speaking" : "idle", mood = "neutral", lookAt = 0, nod = 0,
}) {
  const look = LOOKS[gender] || LOOKS.m;
  const [f, setF] = useState({ mouth: 0, blink: 0, gx: 0, gy: 0, hx: 0, hy: 0, rot: 0, breath: 0, smile: 0, brow: 0 });
  const pulseRef = useRef(0);
  const lastPulse = useRef(pulse);
  const nodRef = useRef({ t: -10, amp: 0 });
  const notesRef = useRef({ until: 0, next: 0 });
  const blinkRef = useRef({ next: 0, until: 0 });
  const propsRef = useRef({});
  propsRef.current = { speaking, state, mood, lookAt };
  const cur = useRef({ ...f });

  // Wortgrenze -> Mund öffnet sich kräftig
  useEffect(() => {
    if (pulse !== lastPulse.current) {
      pulseRef.current = 1;
      lastPulse.current = pulse;
    }
  }, [pulse]);

  // Nicken von aussen (Reaktion, Panel-Partner)
  useEffect(() => {
    if (nod) nodRef.current = { t: performance.now() / 1000, amp: 1 };
  }, [nod]);

  // Gute Antwort: deutlich nicken
  useEffect(() => {
    if (mood === "positiv") nodRef.current = { t: performance.now() / 1000, amp: 1.3 };
  }, [mood]);

  useEffect(() => {
    let raf;
    const t0 = performance.now();
    const tick = (nowMs) => {
      const now = nowMs / 1000;
      const t = (nowMs - t0) / 1000;
      const p = propsRef.current;
      const c = cur.current;

      // Mund
      let mouth;
      if (p.speaking) {
        pulseRef.current *= 0.86;
        const osc = Math.abs(Math.sin(t * 10.5 + Math.sin(t * 2.7) * 2)) * 0.55;
        mouth = Math.min(1, 0.12 + osc * (0.5 + pulseRef.current * 0.5) + pulseRef.current * 0.35);
      } else mouth = c.mouth > 0.01 ? c.mouth * 0.7 : 0;

      // Blinzeln (öfter beim Zuhören, manchmal doppelt)
      const b = blinkRef.current;
      if (!b.next) b.next = now + 2 + Math.random() * 3;
      if (now > b.next) {
        b.until = now + 0.13;
        b.next = now + (Math.random() < 0.15 ? 0.3 : 2.2 + Math.random() * 3.5);
      }
      const blink = now < b.until ? 1 : 0;

      // Notizen: beim Zuhören ab und zu kurz nach unten schauen
      const n = notesRef.current;
      if (p.state === "listening") {
        if (!n.next) n.next = now + 5 + Math.random() * 6;
        if (now > n.next) {
          n.until = now + 1.2 + Math.random() * 1.2;
          n.next = now + 7 + Math.random() * 8;
        }
        // gelegentlich zustimmend nicken
        if (Math.random() < 0.0025 && now - nodRef.current.t > 3) nodRef.current = { t: now, amp: 0.55 };
      } else n.next = 0;
      const notes = p.state === "listening" && now < n.until;

      // Blickziel
      let gx = p.lookAt * 3.2;
      let gy = 0;
      let hx = p.lookAt * 3;
      let hy = 0;
      let rot = p.lookAt * 3;
      if (p.state === "thinking") {
        gx = 3.2;
        gy = -2.6;
        hx = 2;
        rot = 4;
      } else if (notes) {
        gy = 3.2;
        hy = 3.5;
        gx = 0.5;
      }
      // Mikrobewegungen
      gx += Math.sin(t * 0.7) * 0.4;
      gy += Math.sin(t * 0.9 + 1) * 0.3;
      rot += Math.sin(t * 0.45) * 1.4 + (p.speaking ? Math.sin(t * 1.7) * 1.2 : 0);
      hx += Math.sin(t * 0.33) * 0.8;

      // Nicken (gedämpfte Schwingung)
      const nd = nodRef.current;
      const dt = now - nd.t;
      if (dt < 1.4) hy += Math.sin(dt * 11) * Math.exp(-dt * 3) * 4 * nd.amp;

      const smileT = p.mood === "positiv" ? 1 : p.mood === "skeptisch" ? -1 : p.state === "listening" ? 0.25 : 0;
      const browT = p.mood === "skeptisch" ? 1 : 0;
      const k = 0.12;
      const next = {
        mouth,
        blink,
        gx: lerp(c.gx, gx, 0.18),
        gy: lerp(c.gy, gy, 0.18),
        hx: lerp(c.hx, hx, k),
        hy: lerp(c.hy, hy, 0.35),
        rot: lerp(c.rot, rot, k),
        breath: Math.sin(t * 1.6) * 1.1,
        smile: lerp(c.smile, smileT, 0.06),
        brow: lerp(c.brow, browT, 0.08),
      };
      cur.current = next;
      setF(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const mouthH = 1.5 + f.mouth * 11;
  const mouthW = 15 - f.mouth * 3;
  const eyeRy = f.blink ? 0.6 : 5;
  const s = f.smile; // -1 … 1
  const speakingNow = state === "speaking";

  return (
    <div className={`flex flex-col items-center transition-all duration-500 ${active ? "opacity-100" : "scale-90 opacity-60"}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <div
          className={`absolute inset-0 rounded-full transition-all duration-300 ${speakingNow ? "scale-105 opacity-100" : "scale-100 opacity-0"}`}
          style={{ boxShadow: `0 0 0 6px ${look.accent}55, 0 0 60px 10px ${look.accent}44` }}
        />
        <svg viewBox="0 0 200 200" width={size} height={size} className="rounded-full">
          <defs>
            <radialGradient id={`bg-${gender}`} cx="50%" cy="35%" r="75%">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </radialGradient>
            <clipPath id={`clip-${gender}`}>
              <circle cx="100" cy="100" r="100" />
            </clipPath>
          </defs>
          <circle cx="100" cy="100" r="100" fill={`url(#bg-${gender})`} />
          <g clipPath={`url(#clip-${gender})`}>
            {/* Atmen: Oberkörper hebt sich minimal */}
            <g transform={`translate(0 ${-f.breath * 0.6})`}>
              {gender === "f" && (
                <path d="M52 92 Q48 40 100 34 Q152 40 148 92 L152 150 Q100 162 48 150 Z" fill={look.hair}
                  transform={`translate(${f.hx * 0.8} ${f.hy * 0.6})`} />
              )}
              <path d="M30 210 Q34 160 72 150 L128 150 Q166 160 170 210 Z" fill={look.suit} />
              <path d="M84 150 L100 182 L116 150 Z" fill={look.shirt} />
              {gender === "m" && <path d="M97 156 L103 156 L106 186 L100 194 L94 186 Z" fill="#7f1d1d" />}
              {gender === "f" && <circle cx="100" cy="166" r="2.4" fill="#e5e7eb" />}
              <rect x="88" y="122" width="24" height="30" rx="8" fill={look.skin} />
              <path d="M88 140 Q100 148 112 140 L112 132 L88 132 Z" fill="#000" opacity="0.08" />
            </g>
            {/* Kopf: Neigen, Drehen, Nicken */}
            <g transform={`translate(${f.hx} ${f.hy - f.breath * 0.4}) rotate(${f.rot} 100 120)`}>
              <ellipse cx="100" cy="88" rx="38" ry="45" fill={look.skin} />
              <ellipse cx="62" cy="92" rx="5" ry="9" fill={look.skin} />
              <ellipse cx="138" cy="92" rx="5" ry="9" fill={look.skin} />
              {gender === "m" ? (
                <path d="M62 80 Q60 44 100 42 Q140 44 138 80 Q132 62 118 58 Q100 66 76 60 Q66 66 62 80 Z" fill={look.hair} />
              ) : (
                <path d="M62 92 Q58 46 100 42 Q144 46 138 92 Q132 66 112 58 Q92 72 66 70 Q62 80 62 92 Z" fill={look.hair} />
              )}
              {/* Augenbrauen: beim Sprechen leicht gehoben, skeptisch = eine hoch, eine tief */}
              <g transform={`translate(0 ${speakingNow ? -1.2 * f.mouth : 0})`}>
                <path d={`M76 ${76 + f.brow * 1.5} Q84 ${72 + f.brow * 1.5} 92 ${75 + f.brow * 2.5}`} stroke={look.hair} strokeWidth="3" fill="none" strokeLinecap="round" />
                <path d={`M108 ${75 - f.brow * 3} Q116 ${72 - f.brow * 4} 124 ${76 - f.brow * 2}`} stroke={look.hair} strokeWidth="3" fill="none" strokeLinecap="round" />
              </g>
              {/* Augen mit Blickrichtung */}
              <g>
                <ellipse cx="84" cy="88" rx="5" ry={eyeRy} fill="#fff" />
                <ellipse cx="116" cy="88" rx="5" ry={eyeRy} fill="#fff" />
                {!f.blink && (
                  <g transform={`translate(${f.gx * 0.55} ${f.gy * 0.55})`}>
                    <circle cx="84.5" cy="88.5" r="3" fill="#1f2937" />
                    <circle cx="116.5" cy="88.5" r="3" fill="#1f2937" />
                    <circle cx="85.5" cy="87.3" r="0.9" fill="#fff" />
                    <circle cx="117.5" cy="87.3" r="0.9" fill="#fff" />
                  </g>
                )}
                {/* Lächeln hebt die Unterlider */}
                {s > 0.2 && !f.blink && (
                  <>
                    <path d="M79 93 Q84 91 89 93" stroke={look.skin} strokeWidth={2.2 * s} fill="none" />
                    <path d="M111 93 Q116 91 121 93" stroke={look.skin} strokeWidth={2.2 * s} fill="none" />
                  </>
                )}
              </g>
              <path d="M100 92 Q97 104 101 107" stroke="#00000030" strokeWidth="2" fill="none" strokeLinecap="round" />
              {/* Mund */}
              {f.mouth > 0.02 ? (
                <g>
                  <ellipse cx="100" cy="117" rx={mouthW / 1.6} ry={mouthH / 2 + 0.5} fill="#7a2e2e" />
                  {f.mouth > 0.35 && <rect x={100 - mouthW / 2.6} y={117 - mouthH / 2} width={mouthW / 1.3} height="2.2" rx="1" fill="#fff" opacity="0.85" />}
                </g>
              ) : (
                <path
                  d={`M${90 - Math.max(0, s) * 2} ${116 - Math.max(0, s) * 1.5} Q100 ${118 + s * 6} ${110 + Math.max(0, s) * 2} ${116 - Math.max(0, s) * 1.5 + Math.min(0, s) * -1.2}`}
                  stroke="#9a3b3b" strokeWidth="2.6" fill="none" strokeLinecap="round"
                />
              )}
              {(gender === "f" || s > 0.3) && (
                <>
                  <ellipse cx="78" cy="104" rx="6" ry="3" fill="#f43f5e" opacity={0.12 + Math.max(0, s) * 0.12} />
                  <ellipse cx="122" cy="104" rx="6" ry="3" fill="#f43f5e" opacity={0.12 + Math.max(0, s) * 0.12} />
                </>
              )}
            </g>
          </g>
        </svg>
        {state === "thinking" && (
          <div className="absolute -top-1 right-4 flex gap-1 rounded-full bg-white/10 px-2.5 py-1.5 backdrop-blur">
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-white/70" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </div>
        )}
      </div>
      {name && (
        <div className="mt-4 text-center">
          <div className="text-base font-semibold text-white">{name}</div>
          <div className="text-sm text-slate-400">{role}</div>
        </div>
      )}
    </div>
  );
}
