import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { CheckCircle2, FileText, KanbanSquare, MousePointerClick } from "lucide-react";
import PageHeader, { EmptyState } from "../components/PageHeader.jsx";
import { ErrorBox } from "../components/ui.jsx";
import { Skeleton } from "@/components/ui/skeleton";
import { CompanyLogo } from "@/components/dashboard";
import { cn } from "@/lib/utils";
import { api } from "../api.js";
import GmailSync from "../components/GmailSync.jsx";
import ApplicationPanel from "../components/ApplicationPanel.jsx";

export const STATUSES = ["Entdeckt", "In Vorbereitung", "Freigegeben", "Abgeschickt", "Interview", "Angebot", "Absage"];
export const STATUS_DOT = {
  Entdeckt: "#94A3B8",
  "In Vorbereitung": "#D97706",
  Freigegeben: "#4F46E5",
  Abgeschickt: "#0284C7",
  Interview: "#7C3AED",
  Angebot: "#16A34A",
  Absage: "#B42318",
};

function scoreCls(s) {
  return s >= 80 ? "bg-ok-bg text-ok-text" : s >= 60 ? "bg-warn-bg text-warn" : "bg-err-bg text-err";
}

function AppCard({ app, onDragStart, onOpen }) {
  const j = app.job || {};
  const filled = app.autofill?.length > 0;
  return (
    <motion.div
      layout
      layoutId={`app-${app.id}`}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      draggable
      onDragStart={(e) => onDragStart(e, app)}
      onClick={onOpen}
      className="cursor-grab rounded-[12px] border border-line bg-white p-2.5 shadow-[var(--shadow-card)] transition-colors hover:border-accent-line active:cursor-grabbing"
    >
      <div className="flex items-center justify-between gap-2">
        <CompanyLogo company={j.company} domain={j.domain} size={28} />
        {j.match_score != null && <span className={cn("num rounded-md px-1.5 py-0.5 text-[11px] font-semibold", scoreCls(j.match_score))}>{j.match_score}</span>}
      </div>
      <div className="mt-2 truncate text-[13px] font-semibold text-ink" title={j.company}>{j.company}</div>
      <div className="line-clamp-2 text-xs leading-snug text-muted" title={j.title}>{j.title}</div>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium">
        <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: STATUS_DOT[app.status] }} />
        {filled ? (
          <span className="inline-flex items-center gap-1 text-[#0E7490]"><MousePointerClick size={11} /> ausgefüllt</span>
        ) : app.approved ? (
          <span className="inline-flex items-center gap-1 text-accent-hover"><CheckCircle2 size={11} /> Autofill bereit</span>
        ) : app.has_documents ? (
          <span className="inline-flex items-center gap-1 text-warn"><FileText size={11} /> Entwurf</span>
        ) : (
          <span className="text-muted">keine Unterlagen</span>
        )}
      </div>
    </motion.div>
  );
}

export default function Applications() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [apps, setApps] = useState(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(null);

  const load = useCallback(() => api.get("/api/applications").then(setApps).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const onDragStart = (e, app) => {
    e.dataTransfer.setData("text/plain", String(app.id));
    e.dataTransfer.effectAllowed = "move";
  };

  const onDrop = async (e, status) => {
    e.preventDefault();
    setOver(null);
    const appId = Number(e.dataTransfer.getData("text/plain"));
    const app = apps.find((a) => a.id === appId);
    if (!app || app.status === status) return;
    setApps((as) => as.map((a) => (a.id === appId ? { ...a, status } : a))); // sofort anzeigen
    try {
      await api.put(`/api/applications/${appId}`, { status });
    } catch (err) {
      setError(err.message);
      setApps((as) => as.map((a) => (a.id === appId ? app : a)));
    }
  };

  return (
    <>
      <PageHeader title="Bewerbungen" subtitle="Pipeline von „Entdeckt“ bis „Angebot“. Karten per Drag & Drop verschieben, Klick öffnet die Unterlagen." />
      <div className="space-y-5">
        <ErrorBox>{error}</ErrorBox>
        <GmailSync apps={apps || []} onStatusChanged={load} />
        {apps === null ? (
          <div className="grid grid-cols-7 gap-2.5">{STATUSES.map((s) => <Skeleton key={s} className="h-64 rounded-[14px]" />)}</div>
        ) : apps.length === 0 ? (
          <EmptyState icon={KanbanSquare} title="Noch keine Bewerbungen" text="Im Stellen-Radar bei einer passenden Stelle auf „Bewerben“ klicken." action="Zum Stellen-Radar" onAction={() => navigate("/stellen")} />
        ) : (
          <LayoutGroup>
            <div className="grid grid-cols-7 gap-2.5 pb-4">
              {STATUSES.map((status) => {
                const items = apps.filter((a) => a.status === status);
                return (
                  <div
                    key={status}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setOver(status);
                    }}
                    onDragLeave={() => setOver(null)}
                    onDrop={(e) => onDrop(e, status)}
                    className={cn(
                      "flex min-w-0 flex-col rounded-[14px] border p-2 transition-colors",
                      over === status ? "border-accent-line bg-accent-soft" : "border-line bg-page"
                    )}
                  >
                    <div className="mb-2.5 flex items-center gap-2 px-1 pt-0.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_DOT[status] }} />
                      <span className="truncate text-[13px] font-semibold text-ink">{status}</span>
                      <span className="num ml-auto rounded-md bg-white px-1.5 text-xs text-muted ring-1 ring-line">{items.length}</span>
                    </div>
                    <div className="flex min-h-[140px] flex-1 flex-col gap-2">
                      <AnimatePresence initial={false}>
                        {items.map((a) => (
                          <AppCard key={a.id} app={a} onDragStart={onDragStart} onOpen={() => navigate(`/bewerbungen/${a.id}`)} />
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                );
              })}
            </div>
          </LayoutGroup>
        )}
      </div>
      <ApplicationPanel id={id} onClose={() => navigate("/bewerbungen")} onChanged={load} />
    </>
  );
}
