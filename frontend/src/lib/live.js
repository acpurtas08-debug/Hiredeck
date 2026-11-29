// Globaler Live-Strom aller Agenten (SSE /api/runs/stream): laufende Läufe, aktive Agenten,
// Übergaben zwischen Agenten und neue Feed-Einträge. Eine Verbindung für die ganze App.
import { useEffect, useSyncExternalStore } from "react";

const KIND_AGENT = {
  radar: "Radar", interview_prep: "Recherche", prep: "Recherche", application: "Schreiber",
  report: "Bewerter", gmail: "Gmail-Sync", cv: "CV-Parser",
};

let state = { active: {}, working: {}, handoffs: [], connected: false };
const listeners = new Set();
const feedListeners = new Set();
let es = null;
let users = 0;
const lastAgent = {}; // run_id -> letzter Agent (für Übergaben)
const stepAgent = {}; // `${run}:${step}` -> Agent

const set = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

function work(agent, delta) {
  const w = { ...state.working, [agent]: Math.max(0, (state.working[agent] || 0) + delta) };
  return w;
}

function onEvent(ev) {
  const active = { ...state.active };
  const run = ev.run_id && active[ev.run_id];
  switch (ev.type) {
    case "hello":
      for (const r of ev.active || []) active[r.id] = { id: r.id, title: r.title, kind: r.kind, current: r.current, steps: r.steps, sources: r.sources };
      return set({ active, connected: true });
    case "run_start":
      active[ev.run_id] = { id: ev.run_id, title: ev.title, kind: ev.kind, current: "Startet …", steps: 0, sources: 0 };
      lastAgent[ev.run_id] = KIND_AGENT[ev.kind] || null;
      return set({ active });
    case "step_start": {
      const agent = ev.agent && ev.agent !== "Gemini" ? ev.agent : lastAgent[ev.run_id] || KIND_AGENT[ev.run_kind] || "Gemini";
      stepAgent[`${ev.run_id}:${ev.step_id}`] = agent;
      const prev = lastAgent[ev.run_id];
      const handoffs = prev && prev !== agent ? [...state.handoffs.slice(-15), { from: prev, to: agent, ts: Date.now() }] : state.handoffs;
      lastAgent[ev.run_id] = agent;
      if (run) active[ev.run_id] = { ...run, current: ev.text, steps: (run.steps || 0) + 1, agent };
      return set({ active, working: work(agent, 1), handoffs });
    }
    case "step_progress":
      if (run) active[ev.run_id] = { ...run, current: ev.text };
      return set({ active });
    case "step_done":
    case "step_error": {
      const agent = stepAgent[`${ev.run_id}:${ev.step_id}`];
      delete stepAgent[`${ev.run_id}:${ev.step_id}`];
      return set({ working: agent ? work(agent, -1) : state.working });
    }
    case "source":
      if (run) active[ev.run_id] = { ...run, sources: (run.sources || 0) + 1 };
      return set({ active });
    case "result":
    case "error": {
      delete active[ev.run_id];
      // offene Schritte dieses Laufs freigeben
      let working = state.working;
      for (const k of Object.keys(stepAgent)) {
        if (k.startsWith(`${ev.run_id}:`)) {
          working = { ...working, [stepAgent[k]]: Math.max(0, (working[stepAgent[k]] || 0) - 1) };
          delete stepAgent[k];
        }
      }
      delete lastAgent[ev.run_id];
      return set({ active, working });
    }
    case "feed":
      feedListeners.forEach((l) => l(ev.item));
      return undefined;
    default:
      return undefined;
  }
}

function connect() {
  if (es) return;
  es = new EventSource("/api/runs/stream");
  es.onmessage = (m) => {
    try {
      onEvent(JSON.parse(m.data));
    } catch {
      /* ignore */
    }
  };
  es.onerror = () => set({ connected: false }); // EventSource verbindet selbst neu
}

function disconnect() {
  es?.close();
  es = null;
}

/** Live-Zustand abonnieren (öffnet die SSE-Verbindung bei Bedarf). */
export function useLive() {
  useEffect(() => {
    users += 1;
    connect();
    return () => {
      users -= 1;
      if (!users) disconnect();
    };
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Neue Feed-Einträge (agent_events) live erhalten. */
export function useFeed(onItem) {
  useEffect(() => {
    feedListeners.add(onItem);
    return () => feedListeners.delete(onItem);
  }, [onItem]);
}
