// Agent-Orb: 3D (lazy, nur EIN WebGL-Canvas gleichzeitig) mit 2D-Fallback
// (prefers-reduced-motion, kein WebGL, oder ein anderer Orb belegt den Canvas schon).
import { Component, lazy, Suspense, useEffect, useRef, useState } from "react";

const Orb3D = lazy(() => import("./AgentOrb3D.jsx"));

let slotOwner = null; // nur ein WebGL-Canvas gleichzeitig
const listeners = new Set();
const notify = () => listeners.forEach((l) => l());

const webglOk = (() => {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
})();
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function useWebglSlot(want) {
  const id = useRef(Symbol("orb"));
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
      if (slotOwner === id.current) {
        slotOwner = null;
        notify();
      }
    };
  }, []);
  useEffect(() => {
    if (want && !slotOwner) {
      slotOwner = id.current;
      notify();
    }
    if (!want && slotOwner === id.current) {
      slotOwner = null;
      notify();
    }
  });
  return slotOwner === id.current;
}

class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function AgentOrb({ state = "idle", pulse = 0, size = 200, prefer3d = true }) {
  const want3d = prefer3d && webglOk && !reducedMotion();
  const has3d = useWebglSlot(want3d);
  const fallback = <Orb2D state={state} pulse={pulse} size={size} still={reducedMotion()} />;
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-full bg-[#0b1020] shadow-[0_10px_40px_-12px_rgba(79,70,229,0.55)] ring-1 ring-white/5"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {has3d ? (
        <Boundary fallback={fallback}>
          <Suspense fallback={fallback}>
            <Orb3D state={state} pulse={pulse} size={size} />
          </Suspense>
        </Boundary>
      ) : (
        fallback
      )}
    </div>
  );
}

/** 2D-Variante: rotierende Punktkugel auf Canvas. */
function Orb2D({ state, pulse, size, still }) {
  const ref = useRef();
  const props = useRef({ state, pulse });
  props.current = { state, pulse };
  useEffect(() => {
    const cv = ref.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = size * dpr;
    cv.height = size * dpr;
    const ctx = cv.getContext("2d");
    const n = size > 100 ? 320 : 140;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const pts = Array.from({ length: n }, (_, i) => {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      return [Math.cos(golden * i) * r, y, Math.sin(golden * i) * r];
    });
    let raf;
    let rot = 0;
    let impulse = 0;
    let lastPulse = props.current.pulse;
    let scale = 1;
    let last = performance.now();
    const draw = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { state: st, pulse: p } = props.current;
      if (p !== lastPulse) {
        lastPulse = p;
        impulse = 1;
      }
      impulse *= Math.exp(-dt * 4);
      const speed = st === "search" ? 0.9 : st === "think" ? 0.22 : st === "done" ? 1.2 : 0.35;
      if (!still) rot += speed * dt;
      scale += ((st === "done" ? 0.35 : 1) - scale) * Math.min(1, dt * 1.6);
      const alpha = st === "done" ? Math.max(0, (scale - 0.35) / 0.65) : 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      const R = size * 0.36 * scale * (1 + impulse * 0.12);
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      for (const [x, y, z] of pts) {
        const xr = x * c - z * s;
        const zr = x * s + z * c;
        const depth = (zr + 1) / 2;
        const t = (y + 1) / 2;
        const col = st === "error" ? "239,68,68" : `${Math.round(99 + (34 - 99) * t)},${Math.round(102 + (211 - 102) * t)},${Math.round(241 + (238 - 241) * t)}`;
        ctx.fillStyle = `rgba(${col},${(0.25 + depth * 0.75) * alpha})`;
        ctx.beginPath();
        ctx.arc(size / 2 + xr * R, size / 2 + y * R, (0.6 + depth * 1.2) * (size / 200) * (1 + impulse * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
      const glow = st === "think" ? 0.55 + Math.sin(now / 400) * 0.2 : 0.35;
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, R * 0.5);
      g.addColorStop(0, `rgba(165,180,252,${glow * alpha})`);
      g.addColorStop(1, "rgba(165,180,252,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size, still]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}
