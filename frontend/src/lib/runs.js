// Live-Schritte eines Agent-Laufs per Server-Sent Events (GET /api/runs/{id}/events).
import { useEffect, useRef, useState } from "react";

export const newRunId = () => (crypto.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/[^a-f0-9]/gi, "").slice(0, 12);

const EMPTY = {
  title: "",
  kind: "",
  status: "waiting", // waiting | running | done | error | missing
  steps: [], // {id, text, kind, agent, status: running|done|error, dur, result, progress, message}
  sources: [], // {url, title, domain}
  startedAt: null, // ms (Client-Zeit)
  duration: null, // s (nach Ende)
  result: null,
  error: null,
  pulse: 0, // zählt fertige Schritte (Lichtimpuls der Orb)
  activeKind: null, // kind des jüngsten laufenden Schritts
};

/** Abonniert einen Lauf. Gibt den aktuellen Zustand zurück (oder null ohne runId). */
export function useRun(runId, { onDone, onError } = {}) {
  const [state, setState] = useState(EMPTY);
  const cb = useRef({ onDone, onError });
  cb.current = { onDone, onError };

  useEffect(() => {
    if (!runId) return undefined;
    setState({ ...EMPTY, startedAt: Date.now() });
    let lastSeq = 0;
    let fired = false;
    const es = new EventSource(`/api/runs/${runId}/events`);
    es.onmessage = (msg) => {
      const ev = JSON.parse(msg.data);
      if (ev.seq && ev.seq <= lastSeq) return; // nach Reconnect nicht doppelt
      if (ev.seq) lastSeq = ev.seq;
      setState((s) => reduce(s, ev));
      if (!fired && ev.type === "result") {
        fired = true;
        cb.current.onDone?.(ev);
      }
      if (!fired && ev.type === "error") {
        fired = true;
        cb.current.onError?.(ev);
      }
    };
    es.addEventListener("end", (msg) => {
      es.close();
      const d = JSON.parse(msg.data || "{}");
      if (d.type === "missing") setState((s) => ({ ...s, status: "missing" }));
    });
    return () => es.close();
  }, [runId]);

  return runId ? state : null;
}

function reduce(s, ev) {
  switch (ev.type) {
    case "run_start":
      // Startzeit vom Server übernehmen (wichtig beim späteren Öffnen eines laufenden Laufs)
      return { ...s, title: ev.title, kind: ev.kind, status: "running", startedAt: Date.now() - ev.t * 1000 };
    case "step_start":
      return {
        ...s,
        status: "running",
        activeKind: ev.kind,
        steps: [...s.steps, { id: ev.step_id, text: ev.text, kind: ev.kind, agent: ev.agent, status: "running", t: ev.t }],
      };
    case "step_progress":
      return { ...s, steps: s.steps.map((st) => (st.id === ev.step_id ? { ...st, progress: ev.text } : st)) };
    case "step_done":
    case "step_error": {
      const steps = s.steps.map((st) =>
        st.id === ev.step_id
          ? { ...st, status: ev.type === "step_done" ? "done" : "error", dur: ev.dur, result: ev.result, message: ev.message, progress: null }
          : st,
      );
      const running = steps.filter((st) => st.status === "running");
      return { ...s, steps, pulse: s.pulse + 1, activeKind: running.length ? running[running.length - 1].kind : null };
    }
    case "source":
      return s.sources.some((x) => x.url === ev.url) ? s : { ...s, sources: [...s.sources, { url: ev.url, title: ev.title, domain: ev.domain }] };
    case "result":
      return { ...s, status: "done", result: ev, duration: ev.dur, activeKind: null };
    case "error":
      return { ...s, status: "error", error: ev.message, duration: ev.dur, activeKind: null };
    default:
      return s;
  }
}

/** Orb-Zustand aus dem Lauf ableiten. */
export function orbState(run) {
  if (!run) return "idle";
  if (run.status === "done") return "done";
  if (run.status === "error") return "error";
  if (run.activeKind === "search" || run.activeKind === "fetch" || run.activeKind === "scan") return "search";
  if (run.activeKind === "think") return "think";
  return "work";
}

export const fmtDur = (s) => (s == null ? "" : s < 10 ? `${s.toFixed(1).replace(".", ",")} s` : s < 90 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
