// Schmale Live-Leiste oben: erscheint, solange ein Agent arbeitet. Klick öffnet den Lauf mit allen Schritten.
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import AgentOrb from "./agent/AgentOrb.jsx";
import AgentRun from "./agent/AgentRun.jsx";
import { useLive } from "../lib/live.js";

export default function LiveBar() {
  const { active } = useLive();
  const [open, setOpen] = useState(null);
  const runs = Object.values(active);
  const run = runs[runs.length - 1];

  return (
    <>
      <AnimatePresence>
        {run && (
          <motion.button
            initial={{ opacity: 0, y: -8, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -8, height: 0 }}
            onClick={() => setOpen(run.id)}
            className="mb-5 flex w-full items-center gap-3 overflow-hidden rounded-xl border border-accent-line bg-accent-soft/70 px-3 py-2 text-left text-[13px] backdrop-blur hover:bg-accent-soft"
          >
            <AgentOrb state="work" size={28} prefer3d={false} />
            <span className="shrink-0 font-semibold text-accent-hover">{run.title}</span>
            <span className="shimmer-text min-w-0 flex-1 truncate">{run.current}</span>
            <span className="num shrink-0 text-[11px] text-muted">
              {run.steps || 0} Schritte{run.sources ? ` · ${run.sources} Quellen` : ""}
              {runs.length > 1 ? ` · +${runs.length - 1} weitere` : ""}
            </span>
          </motion.button>
        )}
      </AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-ink/30 p-6 pt-20 backdrop-blur-sm" onClick={() => setOpen(null)}>
          <div className="relative w-full max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setOpen(null)} className="absolute -top-10 right-0 rounded-full bg-white/90 p-1.5 text-muted shadow hover:text-ink" aria-label="Schliessen">
              <X size={16} />
            </button>
            <AgentRun runId={open} size="large" collapse={false} />
          </div>
        </div>
      )}
    </>
  );
}
