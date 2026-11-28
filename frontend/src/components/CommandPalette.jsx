import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Command } from "cmdk";
import { ArrowRight, MessagesSquare, Plus, Radar, Search } from "lucide-react";
import { NAV } from "./Sidebar.jsx";
import { scanAll } from "@/lib/actions";

// Command-Palette (cmdk): Strg+K / Cmd+K
export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-command-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-command-palette", onOpen);
    };
  }, []);

  const go = (to) => {
    setOpen(false);
    navigate(to);
  };

  const actions = [
    { label: "Neuen Tracker anlegen", icon: Plus, run: () => go("/stellen?neu=1") },
    {
      label: "Jetzt scannen (alle Tracker)",
      icon: Radar,
      run: async () => {
        setNote("Scan wird gestartet …");
        const n = await scanAll().catch(() => 0);
        setNote("");
        go(n ? "/stellen" : "/stellen?neu=1");
      },
    },
    { label: "Interview starten", icon: MessagesSquare, run: () => go("/interview") },
  ];

  const item = "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-ink-2";

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Befehle"
      overlayClassName="fixed inset-0 z-[60] bg-[#0F1222]/30 backdrop-blur-[2px]"
      contentClassName="fixed top-[18%] left-1/2 z-[61] w-[560px] max-w-[92vw] -translate-x-1/2 overflow-hidden rounded-[16px] border border-line bg-card shadow-[0_24px_48px_-12px_rgba(16,24,40,0.25)]"
    >
      <div className="flex items-center gap-2 border-b border-line-soft px-4">
        <Search size={16} className="text-muted" />
        <Command.Input autoFocus placeholder="Seite oder Aktion suchen …" className="h-12 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-[#8A90A2]" />
        <kbd className="num rounded border border-line px-1.5 text-[11px] text-muted">Esc</kbd>
      </div>
      <Command.List className="max-h-[360px] overflow-y-auto p-2">
        <Command.Empty className="px-3 py-6 text-center text-sm text-muted">Nichts gefunden.</Command.Empty>
        <Command.Group heading="Aktionen" className="[&_[cmdk-group-heading]]:label-caps [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
          {actions.map((a) => (
            <Command.Item key={a.label} value={a.label} onSelect={a.run} className={item}>
              <a.icon size={16} className="text-accent" />
              {a.label}
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading="Seiten" className="[&_[cmdk-group-heading]]:label-caps [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-2">
          {NAV.map((n) => (
            <Command.Item key={n.to} value={`Öffnen ${n.label}`} onSelect={() => go(n.to)} className={item}>
              <ArrowRight size={16} className="text-muted" />
              {n.label}
            </Command.Item>
          ))}
        </Command.Group>
      </Command.List>
      {note && <div className="border-t border-line-soft px-4 py-2 text-xs text-muted">{note}</div>}
    </Command.Dialog>
  );
}
