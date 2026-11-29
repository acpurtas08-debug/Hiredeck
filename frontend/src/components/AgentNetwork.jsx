// Agenten-Netzwerk: Knoten leuchten, wenn ein Agent arbeitet; bei einer Übergabe läuft ein Lichtpunkt über die Linie.
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import { useLive } from "../lib/live.js";

const NODES = {
  "CV-Parser": [70, 50],
  Radar: [70, 150],
  Matcher: [210, 150],
  Schreiber: [350, 100],
  Faktencheck: [490, 100],
  "Gmail-Sync": [350, 200],
  Recherche: [210, 255],
  Coach: [350, 300],
  Planer: [490, 255],
  Interviewer: [630, 255],
  Bewerter: [630, 150],
};
const EDGES = [
  ["CV-Parser", "Matcher"], ["Radar", "Matcher"], ["Matcher", "Schreiber"], ["Schreiber", "Faktencheck"],
  ["Recherche", "Faktencheck"], ["Recherche", "Planer"], ["Faktencheck", "Coach"], ["Recherche", "Coach"],
  ["Planer", "Interviewer"], ["Interviewer", "Bewerter"], ["Gmail-Sync", "Schreiber"],
];

export default function AgentNetwork() {
  const { working, handoffs, connected } = useLive();
  const [pulses, setPulses] = useState([]);

  // jede neue Übergabe als Lichtpunkt (1,2 s)
  useEffect(() => {
    const h = handoffs[handoffs.length - 1];
    if (!h || Date.now() - h.ts > 2000 || !NODES[h.from] || !NODES[h.to]) return undefined;
    setPulses((p) => [...p.slice(-6), h]);
    const t = setTimeout(() => setPulses((p) => p.filter((x) => x !== h)), 1300);
    return () => clearTimeout(t);
  }, [handoffs]);

  const busy = Object.entries(working).filter(([, n]) => n > 0).map(([a]) => a);
  return (
    <Card className="px-[22px] py-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-base font-bold text-ink">Agenten-Netzwerk</h2>
        <span className="text-xs text-muted">
          {busy.length ? <span className="font-semibold text-accent">{busy.join(", ")} {busy.length > 1 ? "arbeiten" : "arbeitet"}</span> : connected ? "alle bereit" : "verbinde …"}
        </span>
      </div>
      <svg viewBox="0 0 700 350" className="h-auto w-full">
        <defs>
          <radialGradient id="nodeGlow">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
          </radialGradient>
        </defs>
        {EDGES.map(([a, b]) => {
          const [x1, y1] = NODES[a];
          const [x2, y2] = NODES[b];
          const hot = busy.includes(a) || busy.includes(b);
          return <line key={a + b} x1={x1} y1={y1} x2={x2} y2={y2} stroke={hot ? "var(--color-accent-line)" : "var(--color-line)"} strokeWidth={hot ? 2 : 1.4} />;
        })}
        {pulses.map((h, i) => {
          const [x1, y1] = NODES[h.from];
          const [x2, y2] = NODES[h.to];
          return (
            <motion.circle
              key={`${h.ts}-${i}`}
              r={5}
              fill="#22D3EE"
              style={{ filter: "drop-shadow(0 0 6px #22D3EE)" }}
              initial={{ cx: x1, cy: y1, opacity: 1 }}
              animate={{ cx: x2, cy: y2, opacity: [1, 1, 0] }}
              transition={{ duration: 1.1, ease: "easeInOut" }}
            />
          );
        })}
        {Object.entries(NODES).map(([name, [x, y]]) => {
          const on = busy.includes(name);
          return (
            <g key={name}>
              {on && (
                <motion.circle cx={x} cy={y} fill="url(#nodeGlow)" initial={{ r: 22 }} animate={{ r: [24, 36, 24] }} transition={{ duration: 1.6, repeat: Infinity }} />
              )}
              <circle cx={x} cy={y} r={on ? 15 : 12} fill={on ? "#4F46E5" : "#fff"} stroke={on ? "#22D3EE" : "var(--color-line)"} strokeWidth={2} className="transition-all" />
              <text x={x} y={y + 31} textAnchor="middle" fontSize="12" fontWeight={on ? 700 : 500} fill={on ? "#3730a3" : "#5b6275"}>
                {name}
              </text>
            </g>
          );
        })}
      </svg>
    </Card>
  );
}
