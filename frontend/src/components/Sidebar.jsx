import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { cn, relativeMinutes } from "@/lib/utils";
import { api } from "../api.js";

export const NAV = [
  { to: "/", label: "Command Center", end: true },
  { to: "/profil", label: "Profil" },
  { to: "/stellen", label: "Stellen-Radar" },
  { to: "/bewerbungen", label: "Bewerbungen" },
  { to: "/vorbereitung", label: "Interview-Vorbereitung" },
  { to: "/interview", label: "Interview-Simulator" },
];

function Status({ ok, children }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn("h-[7px] w-[7px] shrink-0 rounded-full", ok === null ? "bg-nav-muted" : ok ? "bg-ok" : "bg-[#F97066]")} />
      <span className="truncate">{children}</span>
    </div>
  );
}

function useStatus() {
  const [s, setS] = useState({ health: null, mail: null });
  useEffect(() => {
    const load = async () => {
      const [health, mail] = await Promise.all([
        api.get("/api/health").catch(() => ({ ok: false })),
        api.get("/api/mail/status").catch(() => null),
      ]);
      setS({ health, mail });
    };
    load();
    const t = setInterval(load, 60000);
    window.addEventListener("settings-changed", load);
    return () => {
      clearInterval(t);
      window.removeEventListener("settings-changed", load);
    };
  }, []);
  return s;
}

export default function Sidebar() {
  const { health, mail } = useStatus();
  const backendOk = health === null ? null : Boolean(health?.ok);
  const llmOk = health === null ? null : Boolean(health?.llm?.key_set && health?.llm?.model);
  // Erweiterung gilt als verbunden, wenn sie sich in den letzten 7 Tagen gemeldet hat
  const extSeen = health?.extension_last_seen && Date.now() - new Date(health.extension_last_seen).getTime() < 7 * 86400000 ? health.extension_last_seen : null;
  const gmailText = !mail
    ? "Gmail …"
    : mail.connected
      ? `Gmail · ${mail.last_sync ? `Sync ${relativeMinutes(mail.last_sync)}` : "noch kein Sync"}`
      : "Gmail nicht verbunden";

  return (
    <nav aria-label="Hauptnavigation" className="sticky top-0 flex h-screen w-[232px] shrink-0 flex-col gap-[22px] bg-nav px-3.5 py-[22px]">
      <div className="flex items-center gap-2.5 px-2">
        <div className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-[linear-gradient(135deg,#6366F1,#22D3EE)] text-[15px] font-bold text-white">
          B
        </div>
        <div>
          <div className="text-sm font-bold text-nav-brand">Bewerbungscockpit</div>
          <div className="text-[11px] text-nav-muted">KI-Jobsuche</div>
        </div>
      </div>

      <div className="flex flex-col gap-0.5 text-sm">
        {NAV.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2.5 rounded-[9px] px-2.5 py-[9px] transition-colors",
                isActive ? "bg-nav-active font-semibold text-nav-active-text" : "text-nav-text hover:bg-white/5 hover:text-nav-brand"
              )
            }
          >
            {({ isActive }) => (
              <>
                <span className={cn("h-[7px] w-[7px] shrink-0 rounded-full", isActive ? "bg-nav-dot" : "bg-transparent")} />
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>

      {health?.demo_mode && (
        <NavLink to="/profil" className="mx-1 mt-auto rounded-[9px] border border-[#6366F1]/40 bg-nav-active px-3 py-2 text-xs font-semibold text-nav-active-text">
          Demo-Modus aktiv
          <span className="block font-normal text-nav-text">Kontaktdaten sind Platzhalter</span>
        </NavLink>
      )}
      <div className={cn("flex flex-col gap-[7px] border-t border-nav-line px-2.5 pt-3 text-xs text-nav-muted", !health?.demo_mode && "mt-auto")}>
        <Status ok={backendOk}>{backendOk === false ? "Backend offline" : "Backend verbunden"}</Status>
        <Status ok={llmOk}>{llmOk ? `Gemini aktiv` : llmOk === false ? "Gemini nicht konfiguriert" : "Gemini …"}</Status>
        <Status ok={mail ? Boolean(mail.connected) : null}>{gmailText}</Status>
        <Status ok={health === null ? null : Boolean(extSeen)}>
          {extSeen ? `Erweiterung · ${relativeMinutes(extSeen)}` : "Erweiterung nicht erkannt"}
        </Status>
        <div className="mt-1 text-[11px] text-nav-muted/80">
          <kbd className="num rounded border border-nav-line px-1">Ctrl K</kbd> Befehle
        </div>
      </div>
    </nav>
  );
}
