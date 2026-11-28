import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Inbox, Loader2, Mail, RefreshCw, Unplug } from "lucide-react";
import { Button } from "./ui.jsx";
import { api } from "../api.js";

export const CATEGORY_CLS = {
  "Eingangsbestätigung": "bg-sky-50 text-sky-700",
  Absage: "bg-rose-50 text-rose-700",
  "Interview-Einladung": "bg-violet-50 text-violet-700",
  "Online-Test": "bg-amber-50 text-amber-700",
  Angebot: "bg-emerald-50 text-emerald-700",
  Sonstiges: "bg-slate-100 text-slate-600",
};

export function MailList({ mails, apps }) {
  if (!mails.length) return <p className="text-sm text-slate-500">Noch keine bewerbungsrelevanten Mails.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {mails.map((m) => {
        const app = apps?.find((a) => a.id === m.application_id);
        return (
          <li key={m.id} className="flex gap-3 py-2.5 text-sm">
            <span className={`h-fit shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${CATEGORY_CLS[m.category] || CATEGORY_CLS.Sonstiges}`}>{m.category}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-slate-800">{m.subject}</div>
              <div className="text-slate-500">{m.summary}</div>
              <div className="mt-0.5 text-xs text-slate-400">
                {m.sender.replace(/<.*>/, "").trim()} · {m.received_at?.slice(0, 16)}
                {app ? ` · Bewerbung: ${app.job?.company}` : m.company ? ` · ${m.company} (keine Bewerbung im Cockpit)` : ""}
                {m.status_change && <span className="ml-1 font-medium text-indigo-600">· Status {m.status_change}</span>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function GmailSync({ apps, onStatusChanged }) {
  const [st, setSt] = useState(null);
  const [mails, setMails] = useState([]);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);

  const load = async () => {
    const s = await api.get("/api/mail/status");
    setSt(s);
    if (s.connected) setMails(await api.get("/api/mail?limit=30"));
    return s;
  };

  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  // Während der Google-Anmeldung im Browser den Status abfragen
  useEffect(() => {
    if (st?.connect_state !== "running") return;
    const t = setInterval(() => load(), 2000);
    return () => clearInterval(t);
  }, [st?.connect_state]);

  const connect = async () => {
    setError("");
    try {
      setSt(await api.post("/api/mail/connect"));
    } catch (e) {
      setError(e.message);
    }
  };

  const sync = async () => {
    setBusy("sync");
    setError("");
    setMsg("");
    try {
      const r = await api.post("/api/mail/sync");
      setMsg(
        `${r.new} neue von ${r.fetched} Mails geprüft, ${r.relevant} bewerbungsrelevant` +
          (r.updates.length ? ` · ${r.updates.length} Status aktualisiert: ${r.updates.map((u) => `${u.company} (${u.change})`).join(", ")}` : "")
      );
      if (r.updates.length) onStatusChanged?.();
      await load();
      setOpen(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const unassigned = mails.filter((m) => !m.application_id && m.company).length;

  const importMails = async () => {
    setBusy("import");
    setError("");
    try {
      const r = await api.post("/api/mail/import");
      setMsg(
        r.created.length
          ? `${r.created.length} Bewerbung(en) übernommen: ${r.created.map((c) => `${c.company} (${c.status})`).join(", ")}`
          : "Mails den bestehenden Bewerbungen zugeordnet."
      );
      onStatusChanged?.();
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const disconnect = async () => {
    if (!confirm("Gmail-Verbindung trennen? (Token wird lokal gelöscht)")) return;
    setSt(await api.post("/api/mail/disconnect"));
    setMails([]);
  };

  if (!st) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 px-5 py-3">
        <Mail size={18} className="text-slate-500" />
        <div className="min-w-0 flex-1 text-sm">
          <span className="font-semibold text-slate-700">Gmail-Sync</span>{" "}
          {st.connected ? (
            <span className="text-slate-500">
              · verbunden{st.email ? ` mit ${st.email}` : ""} · nur Lesezugriff
              {st.last_sync && ` · zuletzt ${new Date(st.last_sync).toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" })}`}
            </span>
          ) : st.connect_state === "running" ? (
            <span className="inline-flex items-center gap-2 text-indigo-600">
              <Loader2 size={13} className="animate-spin" /> Warte auf Google-Anmeldung …
              {st.auth_url && (
                <a href={st.auth_url} target="_blank" rel="noreferrer" className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-500">
                  Google-Anmeldung öffnen
                </a>
              )}
            </span>
          ) : !st.credentials_file ? (
            <span className="text-amber-700">· OAuth-Datei fehlt (data/credentials.json) – Einrichtung siehe README</span>
          ) : (
            <span className="text-slate-500">· nicht verbunden</span>
          )}
        </div>
        {st.connected ? (
          <>
            <Button variant="ghost" icon={open ? ChevronUp : ChevronDown} className="px-2 py-1 text-xs" onClick={() => setOpen(!open)}>
              {mails.length} Mails
            </Button>
            <Button variant="ghost" icon={Unplug} className="px-2 py-1 text-xs" onClick={disconnect} title="Trennen" />
            {unassigned > 0 && (
              <Button variant="secondary" icon={Inbox} loading={busy === "import"} onClick={importMails} title="Bewerbungen, die du vor dem Cockpit verschickt hast">
                {unassigned} ins Kanban übernehmen
              </Button>
            )}
            <Button icon={RefreshCw} loading={busy === "sync"} onClick={sync}>
              Jetzt synchronisieren
            </Button>
          </>
        ) : (
          <Button variant="secondary" icon={Mail} disabled={!st.credentials_file || st.connect_state === "running"} onClick={connect}>
            Mit Gmail verbinden
          </Button>
        )}
      </div>
      {(msg || error || st.connect_error) && (
        <div className={`flex items-start gap-2 border-t border-slate-100 px-5 py-2.5 text-sm ${error || st.connect_error ? "text-rose-700" : "text-emerald-700"}`}>
          {error || st.connect_error ? <AlertTriangle size={15} className="mt-0.5" /> : <CheckCircle2 size={15} className="mt-0.5" />}
          {error || (st.connect_error && `Anmeldung fehlgeschlagen: ${st.connect_error}`) || msg}
        </div>
      )}
      {open && st.connected && (
        <div className="border-t border-slate-100 px-5 py-2">
          <MailList mails={mails} apps={apps} />
        </div>
      )}
    </div>
  );
}
