import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, FileText, KanbanSquare } from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import { Button, Card, ErrorBox } from "../components/ui.jsx";
import { api } from "../api.js";
import GmailSync from "../components/GmailSync.jsx";

export const STATUSES = ["Entdeckt", "In Vorbereitung", "Freigegeben", "Abgeschickt", "Interview", "Angebot", "Absage"];
const COLORS = {
  Entdeckt: "bg-slate-400",
  "In Vorbereitung": "bg-amber-400",
  Freigegeben: "bg-indigo-500",
  Abgeschickt: "bg-sky-500",
  Interview: "bg-violet-500",
  Angebot: "bg-emerald-500",
  Absage: "bg-rose-400",
};

function AppCard({ app, onDragStart }) {
  const navigate = useNavigate();
  const j = app.job || {};
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, app)}
      onClick={() => navigate(`/bewerbungen/${app.id}`)}
      className="cursor-pointer rounded-lg border border-slate-200 bg-white p-3 shadow-sm transition hover:border-indigo-300 hover:shadow"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-sm font-semibold text-slate-800">{j.company}</div>
        {j.match_score != null && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-semibold text-emerald-700">{j.match_score}</span>}
      </div>
      <div className="mt-1 line-clamp-2 text-xs text-slate-500">{j.title}</div>
      <div className="mt-2 flex items-center gap-2 text-xs">
        {app.approved ? (
          <span className="inline-flex items-center gap-1 text-indigo-600">
            <CheckCircle2 size={12} /> freigegeben
          </span>
        ) : app.has_documents ? (
          <span className="inline-flex items-center gap-1 text-amber-600">
            <FileText size={12} /> Entwurf
          </span>
        ) : (
          <span className="text-slate-400">keine Unterlagen</span>
        )}
        <span className="ml-auto text-slate-400">{j.location?.split(",")[0]}</span>
      </div>
    </div>
  );
}

export default function Applications() {
  const [apps, setApps] = useState(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(null);

  useEffect(() => {
    api.get("/api/applications").then(setApps).catch((e) => setError(e.message));
  }, []);

  const onDragStart = (e, app) => e.dataTransfer.setData("text/plain", String(app.id));

  const onDrop = async (e, status) => {
    e.preventDefault();
    setOver(null);
    const id = Number(e.dataTransfer.getData("text/plain"));
    const app = apps.find((a) => a.id === id);
    if (!app || app.status === status) return;
    setApps((as) => as.map((a) => (a.id === id ? { ...a, status } : a))); // sofort anzeigen
    try {
      await api.put(`/api/applications/${id}`, { status });
    } catch (err) {
      setError(err.message);
      setApps((as) => as.map((a) => (a.id === id ? app : a)));
    }
  };

  return (
    <>
      <PageHeader title="Bewerbungen" subtitle="Pipeline von „Entdeckt“ bis „Angebot“. Karten per Drag & Drop verschieben, Klick öffnet die Unterlagen." />
      <div className="space-y-5 p-8">
        <ErrorBox>{error}</ErrorBox>
        <GmailSync apps={apps || []} onStatusChanged={() => api.get("/api/applications").then(setApps)} />
        {apps === null ? (
          <p className="text-sm text-slate-500">Lade …</p>
        ) : apps.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center py-12 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <KanbanSquare size={22} />
              </div>
              <h3 className="font-semibold">Noch keine Bewerbungen</h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">Im Stellen-Radar bei einer passenden Stelle auf „Bewerben“ klicken.</p>
              <Link to="/stellen">
                <Button className="mt-5">Zum Stellen-Radar</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-4">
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
                  className={`flex min-w-[170px] flex-1 flex-col rounded-xl border p-2.5 transition ${
                    over === status ? "border-indigo-400 bg-indigo-50/60" : "border-slate-200 bg-slate-100/60"
                  }`}
                >
                  <div className="mb-3 flex items-center gap-2 px-1">
                    <span className={`h-2 w-2 rounded-full ${COLORS[status]}`} />
                    <span className="text-sm font-semibold text-slate-700">{status}</span>
                    <span className="ml-auto rounded-full bg-white px-2 text-xs text-slate-500">{items.length}</span>
                  </div>
                  <div className="flex min-h-[120px] flex-1 flex-col gap-2">
                    {items.map((a) => (
                      <AppCard key={a.id} app={a} onDragStart={onDragStart} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
