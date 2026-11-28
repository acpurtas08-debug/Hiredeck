import { useState } from "react";
import { Line, LineChart, YAxis } from "recharts";
import { cn } from "@/lib/utils";

/** Sparkline (Recharts) – letzte 14 Tage, ohne Achsen. */
export function Sparkline({ data, width = 70, height = 26, color = "#4F46E5" }) {
  const points = (data || []).map((v, i) => ({ i, v }));
  const flat = points.every((p) => p.v === points[0]?.v);
  return (
    <LineChart width={width} height={height} data={points} margin={{ top: 3, right: 2, bottom: 3, left: 2 }} aria-hidden="true">
      <YAxis hide domain={flat ? [(points[0]?.v || 0) - 1, (points[0]?.v || 0) + 1] : ["dataMin", "dataMax"]} />
      <Line type="monotone" dataKey="v" stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} strokeLinecap="round" />
    </LineChart>
  );
}

const RING = {
  ok: { track: "var(--color-ok-track)", stroke: "var(--color-ok)", text: "text-ok-text" },
  warn: { track: "var(--color-warn-track)", stroke: "#D97706", text: "text-warn" },
  err: { track: "var(--color-err-track)", stroke: "var(--color-err)", text: "text-err" },
};

export const scoreTone = (s) => (s >= 80 ? "ok" : s >= 60 ? "warn" : "err");

/** Score-Ring: grün ≥ 80, Bernstein ≥ 60, sonst rot. */
export function ScoreRing({ score, size = 46 }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const tone = RING[scoreTone(score ?? 0)];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 46 46" role="img" aria-label={`Match-Score ${score ?? "–"}`}>
        <circle cx="23" cy="23" r={r} fill="none" stroke={tone.track} strokeWidth="5" />
        <circle
          cx="23" cy="23" r={r} fill="none" stroke={tone.stroke} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={`${((score ?? 0) / 100) * c} ${c}`} transform="rotate(-90 23 23)"
        />
      </svg>
      <div className={cn("num absolute inset-0 flex items-center justify-center text-[13px] font-semibold", tone.text)}>{score ?? "–"}</div>
    </div>
  );
}

const LOGO_TONES = [
  ["#FDECEC", "#B42318"], ["#E8F1FF", "#1D4ED8"], ["#EEF0FF", "#4338CA"], ["#EAF7EE", "#15803D"], ["#FEF3E2", "#B45309"], ["#F1F3F8", "#3B4152"],
];

export function initials(name = "") {
  const words = name.replace(/\b(AG|GmbH|SE|SA|Ltd|Inc|LLC|plc|& Co\.?|KG|Group|Gruppe)\b/gi, "").trim().split(/[\s\-–&/]+/).filter(Boolean);
  return ((words[0]?.[0] || "") + (words[1]?.[0] || words[0]?.[1] || "")).toUpperCase();
}

/** Firmenlogo über den Google-Favicon-Dienst, sonst Initialen auf farbiger Kachel. */
export function CompanyLogo({ company, domain, size = 42 }) {
  const [failed, setFailed] = useState(!domain);
  const [bg, fg] = LOGO_TONES[[...(company || "")].reduce((a, ch) => a + ch.charCodeAt(0), 0) % LOGO_TONES.length];
  return (
    <div
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-[11px] border border-line-soft text-[15px] font-bold"
      style={{ width: size, height: size, background: failed ? bg : "#fff", color: fg }}
    >
      {failed ? (
        initials(company)
      ) : (
        <img
          src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`}
          alt=""
          width={26}
          height={26}
          onError={() => setFailed(true)}
          onLoad={(e) => e.currentTarget.naturalWidth < 32 && setFailed(true)}
        />
      )}
    </div>
  );
}

export const AGENT_TONES = {
  Radar: ["#E8F1FF", "#1D4ED8"],
  Matcher: ["#EEF0FF", "#3730A3"],
  Schreiber: ["#E8F1FF", "#1D4ED8"],
  Faktencheck: ["#FDECEC", "#B42318"],
  "Gmail-Sync": ["#FEF3E2", "#B45309"],
  Recherche: ["#EAF7EE", "#15803D"],
  Planer: ["#F1F3F8", "#3B4152"],
  Interviewer: ["#EEF0FF", "#4338CA"],
  Bewerter: ["#EAF7EE", "#15803D"],
  "CV-Parser": ["#F1F3F8", "#3B4152"],
  Autofill: ["#E6F7FA", "#0E7490"],
  Pipeline: ["#F1F3F8", "#3B4152"],
};

export function AgentChip({ agent }) {
  const [bg, fg] = AGENT_TONES[agent] || ["#F1F3F8", "#3B4152"];
  return (
    <span className="rounded-[5px] px-[7px] py-[3px] text-[11px] font-bold" style={{ background: bg, color: fg }}>
      {agent}
    </span>
  );
}
