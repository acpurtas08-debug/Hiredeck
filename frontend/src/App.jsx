import { useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { Briefcase, KanbanSquare, MessagesSquare, Radar, UserRound } from "lucide-react";
import Profile from "./pages/Profile.jsx";
import JobRadar from "./pages/JobRadar.jsx";
import Applications from "./pages/Applications.jsx";
import ApplicationDetail from "./pages/ApplicationDetail.jsx";
import Interview, { InterviewPrep } from "./pages/Interview.jsx";
import InterviewRoom from "./pages/InterviewRoom.jsx";
import InterviewReport from "./pages/InterviewReport.jsx";

const NAV = [
  { to: "/profil", label: "Profil", icon: UserRound },
  { to: "/stellen", label: "Stellen-Radar", icon: Radar },
  { to: "/bewerbungen", label: "Bewerbungen", icon: KanbanSquare },
  { to: "/interview", label: "Interview-Simulator", icon: MessagesSquare },
];

function BackendStatus() {
  const [health, setHealth] = useState(null);
  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth({ ok: false }));
  }, []);

  const backendOk = health?.ok;
  const llmOk = health?.llm?.key_set && health?.llm?.model;
  const Dot = ({ ok }) => (
    <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-emerald-400" : "bg-rose-400"}`} />
  );
  return (
    <div className="space-y-1.5 text-xs text-slate-400">
      <div className="flex items-center gap-2">
        <Dot ok={backendOk} /> Backend {health === null ? "…" : backendOk ? "verbunden" : "offline"}
      </div>
      <div className="flex items-center gap-2">
        <Dot ok={llmOk} /> Gemini {llmOk ? health.llm.model : "nicht konfiguriert"}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <div className="flex h-screen">
      <aside className="flex w-64 shrink-0 flex-col bg-slate-900 px-4 py-6 text-slate-100">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500">
            <Briefcase size={18} />
          </div>
          <div>
            <div className="text-sm font-semibold">Bewerbungscockpit</div>
            <div className="text-xs text-slate-400">KI-Jobsuche</div>
          </div>
        </div>
        <nav className="flex-1 space-y-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                  isActive ? "bg-slate-800 text-white" : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-slate-800 px-2 pt-4">
          <BackendStatus />
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <Routes>
          <Route path="/" element={<Navigate to="/profil" replace />} />
          <Route path="/profil" element={<Profile />} />
          <Route path="/stellen" element={<JobRadar />} />
          <Route path="/bewerbungen" element={<Applications />} />
          <Route path="/bewerbungen/:id" element={<ApplicationDetail />} />
          <Route path="/interview" element={<Interview />} />
          <Route path="/interview/:id" element={<InterviewPrep />} />
          <Route path="/interview/:id/raum" element={<InterviewRoom />} />
          <Route path="/interview/:id/bericht" element={<InterviewReport />} />
        </Routes>
      </main>
    </div>
  );
}
