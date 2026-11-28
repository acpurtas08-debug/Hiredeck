import { useEffect, useRef, useState } from "react";

// 2D-Avatar (SVG). Mund wird über Wortgrenzen der Sprachausgabe + leichte Oszillation animiert,
// dazu Blinzeln und Idle-Bewegung. Zwei Looks (f/m) mit Farbvarianten für das Panel.
const LOOKS = {
  f: { skin: "#f1c7a6", hair: "#4a2f22", suit: "#1e3a5f", shirt: "#f8fafc", accent: "#c084fc" },
  m: { skin: "#e8b894", hair: "#2b2b2f", suit: "#334155", shirt: "#e2e8f0", accent: "#38bdf8" },
};

export default function Avatar({ gender = "m", speaking, pulse, name, role, active = true, size = 260 }) {
  const look = LOOKS[gender] || LOOKS.m;
  const [blink, setBlink] = useState(false);
  const [mouth, setMouth] = useState(0);
  const pulseRef = useRef(0);
  const lastPulse = useRef(pulse);

  // Blinzeln in zufälligen Abständen
  useEffect(() => {
    let t;
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 130);
        loop();
      }, 2500 + Math.random() * 3000);
    };
    loop();
    return () => clearTimeout(t);
  }, []);

  // Wortgrenze -> Mund öffnet sich kräftig
  useEffect(() => {
    if (pulse !== lastPulse.current) {
      pulseRef.current = 1;
      lastPulse.current = pulse;
    }
  }, [pulse]);

  useEffect(() => {
    let raf;
    const start = performance.now();
    const tick = (now) => {
      const t = (now - start) / 1000;
      if (speaking) {
        pulseRef.current *= 0.86;
        const osc = Math.abs(Math.sin(t * 10.5 + Math.sin(t * 2.7) * 2)) * 0.55;
        setMouth(Math.min(1, 0.12 + osc * (0.5 + pulseRef.current * 0.5) + pulseRef.current * 0.35));
      } else {
        setMouth((m) => (m > 0.01 ? m * 0.7 : 0));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speaking]);

  const mouthH = 1.5 + mouth * 11;
  const mouthW = 15 - mouth * 3;

  return (
    <div className={`flex flex-col items-center transition-all duration-500 ${active ? "opacity-100" : "scale-90 opacity-60"}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <div
          className={`absolute inset-0 rounded-full transition-all duration-300 ${speaking ? "scale-105 opacity-100" : "scale-100 opacity-0"}`}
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
            <g className="avatar-idle">
              {/* Haare hinten (lang bei f) */}
              {gender === "f" && <path d="M52 92 Q48 40 100 34 Q152 40 148 92 L152 150 Q100 162 48 150 Z" fill={look.hair} />}
              {/* Oberkörper */}
              <path d="M30 210 Q34 160 72 150 L128 150 Q166 160 170 210 Z" fill={look.suit} />
              <path d="M84 150 L100 182 L116 150 Z" fill={look.shirt} />
              {gender === "m" && <path d="M97 156 L103 156 L106 186 L100 194 L94 186 Z" fill="#7f1d1d" />}
              {gender === "f" && <circle cx="100" cy="166" r="2.4" fill="#e5e7eb" />}
              {/* Hals */}
              <rect x="88" y="122" width="24" height="30" rx="8" fill={look.skin} />
              <path d="M88 140 Q100 148 112 140 L112 132 L88 132 Z" fill="#000" opacity="0.08" />
              {/* Kopf */}
              <ellipse cx="100" cy="88" rx="38" ry="45" fill={look.skin} />
              {/* Ohren */}
              <ellipse cx="62" cy="92" rx="5" ry="9" fill={look.skin} />
              <ellipse cx="138" cy="92" rx="5" ry="9" fill={look.skin} />
              {/* Haare vorne */}
              {gender === "m" ? (
                <path d="M62 80 Q60 44 100 42 Q140 44 138 80 Q132 62 118 58 Q100 66 76 60 Q66 66 62 80 Z" fill={look.hair} />
              ) : (
                <path d="M62 92 Q58 46 100 42 Q144 46 138 92 Q132 66 112 58 Q92 72 66 70 Q62 80 62 92 Z" fill={look.hair} />
              )}
              {/* Augenbrauen – heben sich beim Sprechen leicht */}
              <g transform={`translate(0 ${speaking ? -1.2 * mouth : 0})`}>
                <path d="M76 76 Q84 72 92 75" stroke={look.hair} strokeWidth="3" fill="none" strokeLinecap="round" />
                <path d="M108 75 Q116 72 124 76" stroke={look.hair} strokeWidth="3" fill="none" strokeLinecap="round" />
              </g>
              {/* Augen */}
              <g>
                <ellipse cx="84" cy="88" rx="5" ry={blink ? 0.6 : 5} fill="#fff" />
                <ellipse cx="116" cy="88" rx="5" ry={blink ? 0.6 : 5} fill="#fff" />
                {!blink && (
                  <>
                    <circle cx="84.5" cy="88.5" r="3" fill="#1f2937" />
                    <circle cx="116.5" cy="88.5" r="3" fill="#1f2937" />
                    <circle cx="85.5" cy="87.3" r="0.9" fill="#fff" />
                    <circle cx="117.5" cy="87.3" r="0.9" fill="#fff" />
                  </>
                )}
              </g>
              {/* Nase */}
              <path d="M100 92 Q97 104 101 107" stroke="#00000030" strokeWidth="2" fill="none" strokeLinecap="round" />
              {/* Mund */}
              {mouth > 0.02 ? (
                <g>
                  <ellipse cx="100" cy="117" rx={mouthW / 1.6} ry={mouthH / 2 + 0.5} fill="#7a2e2e" />
                  {mouth > 0.35 && <rect x={100 - mouthW / 2.6} y={117 - mouthH / 2} width={mouthW / 1.3} height="2.2" rx="1" fill="#fff" opacity="0.85" />}
                </g>
              ) : (
                <path d="M90 116 Q100 123 110 116" stroke="#9a3b3b" strokeWidth="2.6" fill="none" strokeLinecap="round" />
              )}
              {gender === "f" && (
                <>
                  <ellipse cx="78" cy="104" rx="6" ry="3" fill="#f43f5e" opacity="0.12" />
                  <ellipse cx="122" cy="104" rx="6" ry="3" fill="#f43f5e" opacity="0.12" />
                </>
              )}
            </g>
          </g>
        </svg>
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
