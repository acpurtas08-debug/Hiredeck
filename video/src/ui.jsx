import React from "react";
// Bausteine des Spots: Hintergrund, Browser-Rahmen mit Clip + Zoom, kinetische Titel, Orb, Agenten-Knoten.
import { AbsoluteFill, Easing, interpolate, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";

export const C = {
  bg: "#070a16",
  indigo: "#6366F1",
  cyan: "#22D3EE",
  ink: "#0f1222",
  white: "#f8fafc",
  muted: "#94a3b8",
};
export const FONT = "Inter, 'Segoe UI', system-ui, sans-serif";
export const MONO = "'JetBrains Mono', 'Cascadia Mono', monospace";
const ease = Easing.bezier(0.22, 1, 0.36, 1);

/** Dunkler Hintergrund mit langsam wandernden Indigo/Cyan-Lichtern und feinem Raster. */
export function Backdrop({ children, glow = 1 }) {
  const f = useCurrentFrame();
  const x1 = 30 + Math.sin(f / 90) * 8;
  const x2 = 70 + Math.cos(f / 110) * 8;
  return (
    <AbsoluteFill style={{ background: C.bg, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${x1}% 30%, rgba(99,102,241,${0.32 * glow}), transparent 45%), radial-gradient(circle at ${x2}% 75%, rgba(34,211,238,${0.22 * glow}), transparent 45%)`,
        }}
      />
      <AbsoluteFill
        style={{
          backgroundImage: "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "radial-gradient(ellipse at center, black 30%, transparent 75%)",
        }}
      />
      {children}
    </AbsoluteFill>
  );
}

/** Keyframe-Interpolation: kf = [[frame, wert], …] */
export const kf = (f, frames) =>
  interpolate(f, frames.map((k) => k[0]), frames.map((k) => k[1]), { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });

/**
 * App-Clip im Browser-Rahmen. zoom = [[frame, scale, originX%, originY%], …] (Kamerafahrt in den Clip).
 * startFrom in Sekunden, rate = Abspielgeschwindigkeit. full = ohne Rahmen bildfüllend (z. B. 3D-Raum).
 */
export function AppClip({ src, startFrom = 0, rate = 1, zoom = [[0, 1, 50, 50]], full = false, tilt = true, width = 1500 }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: f, fps, config: { damping: 200 }, durationInFrames: 22 });
  const pts = zoom.length > 1 ? zoom : [zoom[0], [zoom[0][0] + 1, ...zoom[0].slice(1)]];
  const s = kf(f, pts.map((z) => [z[0], z[1]]));
  const ox = kf(f, pts.map((z) => [z[0], z[2]]));
  const oy = kf(f, pts.map((z) => [z[0], z[3]]));
  const video = (
    <OffthreadVideo
      src={staticFile(`clips/${src}.mp4`)}
      startFrom={Math.round(startFrom * fps)}
      playbackRate={rate}
      muted
      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
    />
  );
  if (full) {
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: `scale(${s})`, transformOrigin: `${ox}% ${oy}%` }}>{video}</AbsoluteFill>
      </AbsoluteFill>
    );
  }
  const h = (width * 9) / 16;
  const rot = tilt ? interpolate(enter, [0, 1], [14, 0]) : 0;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 2200, paddingTop: 120 }}>
      <div
        style={{
          width,
          height: h + 40,
          borderRadius: 18,
          overflow: "hidden",
          background: "#0b1020",
          boxShadow: "0 60px 120px -30px rgba(0,0,0,0.75), 0 0 0 1px rgba(255,255,255,0.08), 0 0 80px -10px rgba(99,102,241,0.35)",
          transform: `rotateX(${rot}deg) translateY(${interpolate(enter, [0, 1], [80, 0])}px) scale(${interpolate(enter, [0, 1], [0.92, 1])})`,
          opacity: enter,
        }}
      >
        <div style={{ height: 40, display: "flex", alignItems: "center", gap: 8, padding: "0 16px", background: "#11162a", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          {["#ff5f57", "#febc2e", "#28c840"].map((c) => <div key={c} style={{ width: 12, height: 12, borderRadius: 6, background: c }} />)}
          <div style={{ marginLeft: 16, flex: 1, maxWidth: 520, height: 24, borderRadius: 8, background: "rgba(255,255,255,0.06)", color: C.muted, fontFamily: FONT, fontSize: 13, display: "flex", alignItems: "center", paddingLeft: 12 }}>
            hiredeck · localhost
          </div>
        </div>
        <div style={{ width, height: h, overflow: "hidden", position: "relative" }}>
          <div style={{ position: "absolute", inset: 0, transform: `scale(${s})`, transformOrigin: `${ox}% ${oy}%` }}>{video}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
}

/** Kinetischer Titel: Wörter gleiten gestaffelt hoch; Wörter in *Sternen* bekommen den Verlauf. */
export function Title({ text, sub, at = "bottom", size = 64, delay = 0, dark = true, align = "center" }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = text.split(" ");
  const pos = at === "top" ? { top: 34 } : at === "center" ? { top: "50%", transform: "translateY(-50%)" } : { bottom: 64 };
  const subIn = spring({ frame: f - delay - words.length * 3 - 6, fps, config: { damping: 200 } });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, ...pos, textAlign: align, padding: "0 120px", pointerEvents: "none" }}>
      <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: size, letterSpacing: "-0.035em", lineHeight: 1.05, color: dark ? C.white : C.ink, textShadow: dark ? "0 4px 40px rgba(0,0,0,0.6)" : "none" }}>
        {words.map((w, i) => {
          const s = spring({ frame: f - delay - i * 3, fps, config: { damping: 18, stiffness: 160 } });
          const hi = /^\*.*\*[.,!?]?$/.test(w);
          const clean = w.replace(/\*/g, "");
          return (
            <span key={i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "bottom", marginRight: "0.24em" }}>
              <span
                style={{
                  display: "inline-block",
                  transform: `translateY(${interpolate(s, [0, 1], [110, 0])}%)`,
                  opacity: s,
                  ...(hi ? { background: `linear-gradient(90deg, ${C.indigo}, ${C.cyan})`, WebkitBackgroundClip: "text", color: "transparent" } : {}),
                }}
              >
                {clean}
              </span>
            </span>
          );
        })}
      </div>
      {sub && (
        <div style={{ marginTop: 18, fontFamily: FONT, fontWeight: 500, fontSize: size * 0.42, color: dark ? "#cbd5e1" : "#3b4152", opacity: subIn, transform: `translateY(${interpolate(subIn, [0, 1], [16, 0])}px)` }}>
          {sub}
        </div>
      )}
    </div>
  );
}

/** Kleines Label/Chip (z. B. "0.5 s", Namensschilder). */
export function Chip({ children, x, y, delay = 0, accent = false, size = 26 }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - delay, fps, config: { damping: 14, stiffness: 180 } });
  return (
    <div
      style={{
        position: "absolute", left: x, top: y, transform: `translate(-50%,-50%) scale(${s})`, opacity: s,
        padding: "12px 22px", borderRadius: 999, fontFamily: FONT, fontWeight: 700, fontSize: size,
        color: "white", background: accent ? `linear-gradient(90deg, ${C.indigo}, ${C.cyan})` : "rgba(15,18,34,0.78)",
        border: "1px solid rgba(255,255,255,0.18)", backdropFilter: "blur(10px)", boxShadow: "0 12px 40px rgba(0,0,0,0.45)", whiteSpace: "nowrap",
      }}
    >
      {children}
    </div>
  );
}

/** 2D-Agent-Orb: Fibonacci-Kugel aus Punkten, dreht sich, pulsiert, kann sich auflösen. */
export function Orb({ size = 420, pulse = 0, dissolve = 0, speed = 1 }) {
  const f = useCurrentFrame();
  const n = 520;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const rot = (f / 30) * 0.6 * speed;
  const R = size * 0.38 * (1 - dissolve * 0.6) * (1 + pulse * 0.08 + Math.sin(f / 12) * 0.01);
  const dots = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const x0 = Math.cos(golden * i) * r;
    const z0 = Math.sin(golden * i) * r;
    const x = x0 * Math.cos(rot) - z0 * Math.sin(rot);
    const z = x0 * Math.sin(rot) + z0 * Math.cos(rot);
    const d = (z + 1) / 2;
    const t = (y + 1) / 2;
    const col = `rgb(${Math.round(99 + (34 - 99) * t)},${Math.round(102 + (211 - 102) * t)},${Math.round(241 + (238 - 241) * t)})`;
    dots.push(<circle key={i} cx={size / 2 + x * R} cy={size / 2 + y * R} r={(0.8 + d * 1.9) * (size / 420)} fill={col} opacity={(0.25 + d * 0.75) * (1 - dissolve)} />);
  }
  return (
    <svg width={size} height={size} style={{ overflow: "visible", filter: "drop-shadow(0 0 18px rgba(99,102,241,0.6))" }}>
      <defs>
        <radialGradient id="core">
          <stop offset="0%" stopColor="#e0e7ff" stopOpacity={0.95 * (1 - dissolve)} />
          <stop offset="40%" stopColor="#818cf8" stopOpacity={0.45 * (1 - dissolve)} />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={R * (0.42 + pulse * 0.25)} fill="url(#core)" />
      {dots}
    </svg>
  );
}

/** Wortmarke HireDeck mit Verlaufs-Signet. */
export function Logo({ scale = 1, opacity = 1 }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 26 * scale, opacity }}>
      <div style={{ width: 96 * scale, height: 96 * scale, borderRadius: 26 * scale, background: `linear-gradient(135deg, ${C.indigo}, ${C.cyan})`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: FONT, fontWeight: 800, fontSize: 52 * scale, color: "white", boxShadow: "0 20px 60px rgba(99,102,241,0.5)" }}>
        H
      </div>
      <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 104 * scale, letterSpacing: "-0.045em", color: C.white }}>HireDeck</div>
    </div>
  );
}
