import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle, ArrowLeft, CheckCircle2, Download, ExternalLink, FileText, Loader2, RefreshCw, Save, ShieldCheck, Sparkles, Trash2,
} from "lucide-react";
import { Button, Card, ErrorBox, Field, Input, Select, TextArea } from "../components/ui.jsx";
import { api } from "../api.js";
import { STATUSES } from "./Applications.jsx";
import { MailList } from "../components/GmailSync.jsx";

const lines = (arr) => (arr || []).join("\n");
const fromLines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function AutoTextArea(props) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
    }
  }, [props.value]);
  return (
    <textarea
      ref={ref}
      rows={1}
      {...props}
      className={`w-full resize-none rounded-md border border-transparent bg-transparent px-2 py-1 leading-relaxed outline-none hover:border-slate-200 focus:border-indigo-300 focus:bg-indigo-50/30 ${props.className || ""}`}
    />
  );
}

function LetterEditor({ letter, job, onChange }) {
  const set = (k, v) => onChange({ ...letter, [k]: v });
  return (
    <div className="mx-auto max-w-[720px] rounded-lg border border-slate-200 bg-white px-12 py-10 text-[15px] text-slate-800 shadow-sm">
      <div className="mb-8 text-sm text-slate-500">
        {job.company}
        <br />
        {job.location}
      </div>
      <AutoTextArea className="font-semibold" value={letter.subject || ""} onChange={(e) => set("subject", e.target.value)} />
      <AutoTextArea className="mt-4" value={letter.salutation || ""} onChange={(e) => set("salutation", e.target.value)} />
      {(letter.paragraphs || []).map((p, i) => (
        <AutoTextArea
          key={i}
          className="mt-3 text-justify"
          value={p}
          onChange={(e) => set("paragraphs", letter.paragraphs.map((x, j) => (j === i ? e.target.value : x)))}
        />
      ))}
      <AutoTextArea className="mt-4" value={letter.closing || ""} onChange={(e) => set("closing", e.target.value)} />
      <p className="mt-2 px-2 text-xs text-slate-400">Name, Adresse und Datum werden beim Freigeben automatisch gesetzt.</p>
    </div>
  );
}

function CvEditor({ cv, onChange }) {
  const set = (k, v) => onChange({ ...cv, [k]: v });
  const setItem = (sec, i, patch) => set(sec, cv[sec].map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="space-y-5">
      <Card title="Kurzprofil">
        <TextArea rows={3} value={cv.summary || ""} onChange={(e) => set("summary", e.target.value)} />
      </Card>
      {[
        ["experience", "Berufserfahrung", "company", "role", "bullets"],
        ["education", "Ausbildung", "institution", "degree", "details"],
      ].map(([sec, title, head, sub, list]) => (
        <Card key={sec} title={title}>
          <div className="space-y-4">
            {(cv[sec] || []).map((e, i) => (
              <div key={i}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-semibold">{e[head]}</span>
                  <span className="text-xs text-slate-500">
                    {e.start} – {e.end}
                  </span>
                </div>
                <div className="mb-1.5 text-sm text-slate-500 italic">{e[sub]}</div>
                <TextArea
                  rows={Math.max(2, (e[list] || []).length)}
                  value={lines(e[list])}
                  onChange={(ev) => setItem(sec, i, { [list]: fromLines(ev.target.value) })}
                />
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-400">Ein Stichpunkt pro Zeile. Reihenfolge = Reihenfolge im PDF.</p>
        </Card>
      ))}
      <Card title="Kenntnisse">
        <div className="space-y-2">
          {(cv.skills || []).map((s, i) => (
            <div key={i} className="grid grid-cols-[140px_1fr] items-center gap-3">
              <Input value={s.category} onChange={(e) => set("skills", cv.skills.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))} />
              <Input
                value={(s.items || []).join(", ")}
                onChange={(e) =>
                  set("skills", cv.skills.map((x, j) => (j === i ? { ...x, items: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) } : x)))
                }
              />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function FactCheck({ check, onRecheck, busy }) {
  const issues = check?.issues || [];
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <ShieldCheck size={16} /> Fakten-Check
        </span>
      }
      action={
        <Button variant="ghost" icon={RefreshCw} loading={busy} className="px-2 py-1 text-xs" onClick={onRecheck}>
          Erneut prüfen
        </Button>
      }
    >
      {check?.error ? (
        <p className="text-sm text-amber-700">{check.error}</p>
      ) : check?.ok === undefined ? (
        <p className="text-sm text-slate-500">Noch nicht geprüft.</p>
      ) : issues.length === 0 ? (
        <div className="flex items-start gap-2 text-sm text-emerald-700">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          Alle Aussagen sind durch dein Profil oder die Anzeige belegt.
        </div>
      ) : (
        <ul className="space-y-3">
          {issues.map((it, i) => (
            <li key={i} className="text-sm">
              <div className="flex items-start gap-2">
                <AlertTriangle size={15} className={`mt-0.5 shrink-0 ${it.severity === "hoch" ? "text-rose-500" : "text-amber-500"}`} />
                <div>
                  <div className="text-slate-700 italic">„{it.quote}“</div>
                  <div className="mt-0.5 text-slate-500">{it.problem}</div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-400">Ein zweiter Agent prüft den Entwurf gegen dein Profil. Die Verantwortung für den Inhalt bleibt bei dir.</p>
    </Card>
  );
}

const FILES = [
  ["letter_pdf", "Anschreiben", "PDF"],
  ["letter_docx", "Anschreiben", "DOCX"],
  ["cv_pdf", "Lebenslauf", "PDF"],
  ["cv_docx", "Lebenslauf", "DOCX"],
];

export default function ApplicationDetail() {
  const { id } = useParams();
  const [app, setApp] = useState(null);
  const [tab, setTab] = useState("letter");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const [mails, setMails] = useState([]);

  useEffect(() => {
    api.get(`/api/applications/${id}`).then(setApp).catch((e) => setError(e.message));
    api.get(`/api/mail?application_id=${id}`).then(setMails).catch(() => {});
  }, [id]);

  const run = async (label, fn) => {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const edit = (patch) => {
    setApp((a) => ({ ...a, ...patch }));
    setDirty(true);
  };

  const save = async () => {
    const res = await api.put(`/api/applications/${id}`, { cover_letter: app.cover_letter, cv: app.cv });
    setApp(res);
    setDirty(false);
    return res;
  };

  const generate = () =>
    run("generate", async () => {
      if (app.has_documents && !confirm("Unterlagen neu generieren? Deine Änderungen gehen verloren.")) return;
      setApp(await api.post(`/api/applications/${id}/generate`));
      setDirty(false);
    });

  const approve = () =>
    run("approve", async () => {
      if (dirty) await save();
      setApp(await api.post(`/api/applications/${id}/approve`));
    });

  const setStatus = (status) => run("status", async () => setApp(await api.put(`/api/applications/${id}`, { status })));

  const remove = () =>
    run("delete", async () => {
      if (!confirm("Bewerbung löschen?")) return;
      await api.del(`/api/applications/${id}`);
      window.location.href = "/bewerbungen";
    });

  if (!app)
    return <div className="p-8">{error ? <ErrorBox>{error}</ErrorBox> : <p className="text-sm text-slate-500">Lade …</p>}</div>;

  const job = app.job || {};

  return (
    <>
      <header className="border-b border-slate-200 bg-white px-8 py-5">
        <Link to="/bewerbungen" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft size={14} /> Bewerbungen
        </Link>
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{job.company}</h1>
            <p className="mt-0.5 truncate text-sm text-slate-500">
              {job.title} · {job.location}
            </p>
          </div>
          <Select className="w-44" value={app.status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
          {job.url && (
            <a href={job.url} target="_blank" rel="noreferrer">
              <Button variant="secondary" icon={ExternalLink}>
                Anzeige
              </Button>
            </a>
          )}
          <Button variant="secondary" icon={Sparkles} loading={busy === "generate"} onClick={generate}>
            {app.has_documents ? "Neu generieren" : "Unterlagen generieren"}
          </Button>
          {app.has_documents && (
            <>
              <Button variant="secondary" icon={Save} disabled={!dirty} loading={busy === "save"} onClick={() => run("save", save)}>
                Speichern
              </Button>
              <Button icon={CheckCircle2} loading={busy === "approve"} onClick={approve}>
                {app.approved ? "Erneut freigeben" : "Freigeben"}
              </Button>
            </>
          )}
        </div>
      </header>

      <div className="space-y-5 p-8">
        <ErrorBox>{error}</ErrorBox>

        {busy === "generate" && (
          <div className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 px-5 py-4 text-sm text-indigo-800">
            <Loader2 size={16} className="animate-spin" />
            Stellenanzeige laden → Anschreiben und Lebenslauf schreiben → Fakten prüfen … (ca. 20–60 Sekunden)
          </div>
        )}

        {!app.has_documents && busy !== "generate" ? (
          <Card>
            <div className="flex flex-col items-center py-12 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <FileText size={22} />
              </div>
              <h3 className="font-semibold">Noch keine Unterlagen</h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                Der Schreib-Agent erstellt ein Anschreiben und einen angepassten Lebenslauf – nur mit Fakten aus deinem Profil. Danach prüft ein zweiter
                Agent jede Aussage.
              </p>
              <Button className="mt-5" icon={Sparkles} onClick={generate}>
                Unterlagen generieren
              </Button>
            </div>
          </Card>
        ) : (
          app.has_documents && (
            <div className="grid gap-6 xl:grid-cols-3">
              <div className="xl:col-span-2">
                <div className="mb-4 flex gap-1 rounded-lg bg-slate-200/60 p-1 text-sm font-medium">
                  {[
                    ["letter", "Anschreiben"],
                    ["cv", "Lebenslauf"],
                    ["job", "Stellenanzeige"],
                  ].map(([k, label]) => (
                    <button
                      key={k}
                      onClick={() => setTab(k)}
                      className={`flex-1 rounded-md px-3 py-1.5 transition ${tab === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {tab === "letter" && <LetterEditor letter={app.cover_letter || {}} job={job} onChange={(v) => edit({ cover_letter: v })} />}
                {tab === "cv" && <CvEditor cv={app.cv || {}} onChange={(v) => edit({ cv: v })} />}
                {tab === "job" && (
                  <Card>
                    <div className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700">{job.description || "Keine Beschreibung verfügbar."}</div>
                  </Card>
                )}
              </div>

              <div className="space-y-5">
                <Card title="Freigabe">
                  {app.approved ? (
                    <>
                      <div className="mb-3 flex items-start gap-2 text-sm text-emerald-700">
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                        Freigegeben. Die Chrome-Erweiterung kann die Bewerbung jetzt ausfüllen – auf „Absenden“ klickst du selbst.
                      </div>
                      <a
                        href="http://localhost:8000/demo/bewerbungsformular"
                        target="_blank"
                        rel="noreferrer"
                        className="mb-3 inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline"
                      >
                        <ExternalLink size={12} /> Ausfüllen am Demo-Formular testen
                      </a>
                      <div className="grid grid-cols-2 gap-2">
                        {FILES.map(([k, label, ext]) =>
                          app.files?.[k] ? (
                            <a
                              key={k}
                              href={`/api/applications/${id}/files/${k}`}
                              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50"
                            >
                              <Download size={14} className="text-slate-400" />
                              {label}
                              <span className="ml-auto text-xs text-slate-400">{ext}</span>
                            </a>
                          ) : null
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-slate-500">
                      Lies Anschreiben und Lebenslauf, korrigiere direkt im Text und klicke dann auf <b>Freigeben</b>. Erst danach werden PDF und DOCX erzeugt.
                    </p>
                  )}
                  {dirty && <p className="mt-3 text-xs text-amber-600">Ungespeicherte Änderungen.</p>}
                </Card>

                <FactCheck
                  check={app.fact_check}
                  busy={busy === "check"}
                  onRecheck={() =>
                    run("check", async () => {
                      if (dirty) await save();
                      setApp(await api.post(`/api/applications/${id}/check`));
                    })
                  }
                />

                {app.changes?.length > 0 && (
                  <Card title="Was der Agent angepasst hat">
                    <ul className="list-disc space-y-1.5 pl-4 text-sm text-slate-600">
                      {app.changes.map((c, i) => (
                        <li key={i}>{c}</li>
                      ))}
                    </ul>
                  </Card>
                )}

                {mails.length > 0 && (
                  <Card title="E-Mails (Gmail-Sync)">
                    <MailList mails={mails} />
                  </Card>
                )}

                <Button variant="danger" icon={Trash2} onClick={remove}>
                  Bewerbung löschen
                </Button>
              </div>
            </div>
          )
        )}
      </div>
    </>
  );
}
