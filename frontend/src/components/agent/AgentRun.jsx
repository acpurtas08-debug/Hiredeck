// <AgentRun runId=…>: 3D-Orb + Live-Liste der ECHTEN Arbeitsschritte eines Agent-Laufs (per SSE).
// size="large": Orb gross, alle Schritte, Quellen-Chips. size="compact": kleine Orb + letzte 3 Schritte.
// Nach Abschluss klappt die Liste zu einer Zeile zusammen ("… abgeschlossen in 41 s · Details anzeigen").
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Check, ChevronDown, X } from "lucide-react";
import AgentOrb from "./AgentOrb.jsx";
import { fmtDur, orbState, useRun } from "../../lib/runs.js";
import { cn } from "../../lib/utils.js";

export default function AgentRun({ runId, size = "large", title, doneLabel, onDone, onError, dark = false, className, collapse = true }) {
  const run = useRun(runId, { onDone, onError });
  const [open, setOpen] = useState(false);
  const now = useNow(run?.status === "running" || run?.status === "waiting");
  const ended = run?.status === "done" || run?.status === "error";
  // Erst die Abschluss-Animation der Orb zeigen, dann einklappen
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!ended) return undefined;
    const t = setTimeout(() => setSettled(true), 1800);
    return () => clearTimeout(t);
  }, [ended]);
  if (!run) return null;

  const finished = ended && settled;
  const elapsed = ended ? run.duration : run.startedAt ? (now - run.startedAt) / 1000 : 0;
  const stepsDone = run.steps.filter((s) => s.status !== "running").length;
  const counter = `${run.sources.length} ${run.sources.length === 1 ? "Quelle" : "Quellen"} · ${run.steps.length} ${run.steps.length === 1 ? "Schritt" : "Schritte"}`;
  const heading = run.title || title || "Agent arbeitet …";
  const tone = dark
    ? { card: "border-white/10 bg-white/5 text-white", muted: "text-slate-400", line: "border-white/10", chip: "bg-white/10 text-slate-200 hover:bg-white/15" }
    : { card: "border-line bg-card text-ink shadow-[var(--shadow-card)]", muted: "text-muted", line: "border-line-soft", chip: "bg-chip text-ink-2 hover:bg-accent-soft hover:text-accent" };

  // ---------- zusammengeklappt nach Abschluss
  if (finished && collapse && !open) {
    const err = run.status === "error";
    return (
      <motion.button
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        onClick={() => setOpen(true)}
        className={cn("flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[13px]", tone.card, className)}
      >
        <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full", err ? "bg-err-bg text-err" : "bg-ok-bg text-ok")}>
          {err ? <X size={12} /> : <Check size={12} />}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {err ? `Abgebrochen: ${run.error}` : `${doneLabel || run.result?.summary || "Abgeschlossen"}`}
          <span className={cn("ml-1.5", tone.muted)}>
            · in <span className="num">{fmtDur(run.duration)}</span> · {counter}
          </span>
        </span>
        <span className={cn("flex shrink-0 items-center gap-1 font-medium", dark ? "text-indigo-300" : "text-accent")}>
          Details anzeigen <ChevronDown size={14} />
        </span>
      </motion.button>
    );
  }

  const steps = size === "compact" && !open ? run.steps.slice(-3) : run.steps;
  const orbSize = size === "compact" ? 56 : 168;

  return (
    <div className={cn("rounded-2xl border", dark && "dark-run", tone.card, size === "compact" ? "p-3" : "p-5", className)}>
      {/* Kopf */}
      <div className={cn("flex items-center gap-3", size === "compact" ? "mb-0" : "mb-4")}>
        {size === "compact" && <AgentOrb state={orbState(run)} pulse={run.pulse} size={orbSize} />}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{heading}</div>
          <div className={cn("text-xs", tone.muted)}>
            <span className="num">{fmtDur(elapsed || 0)}</span> · {counter}
          </div>
        </div>
        {finished && collapse && (
          <button onClick={() => setOpen(false)} className={cn("text-xs font-medium", dark ? "text-indigo-300" : "text-accent")}>
            Einklappen
          </button>
        )}
        {size === "compact" && steps.length > 0 && (
          <div className="hidden min-w-0 flex-[1.4] md:block">
            <StepList steps={steps} tone={tone} dense />
          </div>
        )}
      </div>

      {size !== "compact" && (
        <div className="flex flex-col items-center gap-5">
          <AgentOrb state={orbState(run)} pulse={run.pulse} size={orbSize} />
          <div className="w-full">
            {run.status === "waiting" && <p className={cn("text-center text-[13px]", tone.muted)}>Verbinde mit dem Agenten …</p>}
            <StepList steps={steps} tone={tone} />
            <Sources sources={run.sources} tone={tone} />
            {run.status === "error" && (
              <p className="mt-3 flex items-center gap-2 rounded-lg bg-err-bg px-3 py-2 text-[13px] text-err">
                <AlertTriangle size={14} /> {run.error}
              </p>
            )}
            {run.status === "done" && run.result?.summary && (
              <p className="mt-3 flex items-center gap-2 rounded-lg bg-ok-bg px-3 py-2 text-[13px] text-ok-text">
                <Check size={14} /> {run.result.summary}
              </p>
            )}
          </div>
        </div>
      )}
      {size === "compact" && (
        <div className="mt-2 md:hidden">
          <StepList steps={steps} tone={tone} dense />
        </div>
      )}
      {size === "compact" && open && <Sources sources={run.sources} tone={tone} />}
    </div>
  );
}

function StepList({ steps, tone, dense }) {
  return (
    <ul className={cn("space-y-1", dense ? "text-[12px]" : "text-[13px]")}>
      <AnimatePresence initial={false}>
        {steps.map((s) => (
          <motion.li
            key={s.id}
            layout
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="flex items-start gap-2"
          >
            <span className="mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center">
              {s.status === "running" ? (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
              ) : s.status === "done" ? (
                <Check size={13} className="text-ok" />
              ) : (
                <X size={13} className="text-err" />
              )}
            </span>
            <span className={cn("min-w-0 flex-1 truncate", s.status === "running" ? "shimmer-text" : s.status === "error" ? tone.muted : "")}>
              {s.progress || s.text}
              {s.status === "done" && s.result && <span className={tone.muted}> · {s.result}</span>}
              {s.status === "error" && s.message && <span> · {s.message}</span>}
            </span>
            {s.dur != null && <span className={cn("num shrink-0 text-[11px]", tone.muted)}>{fmtDur(s.dur)}</span>}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

function Sources({ sources, tone }) {
  if (!sources.length) return null;
  return (
    <div className={cn("mt-3 flex flex-wrap gap-1.5 border-t pt-3", tone.line)}>
      <AnimatePresence initial={false}>
        {sources.map((s) => (
          <motion.a
            key={s.url}
            href={s.url}
            target="_blank"
            rel="noreferrer"
            title={s.title}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            className={cn("flex max-w-[220px] items-center gap-1.5 rounded-full px-2 py-1 text-[12px] transition", tone.chip)}
          >
            <img src={`https://www.google.com/s2/favicons?domain=${s.domain}&sz=32`} alt="" className="h-3.5 w-3.5 rounded-sm" />
            <span className="truncate">{s.domain}</span>
          </motion.a>
        ))}
      </AnimatePresence>
    </div>
  );
}

function useNow(active) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}
