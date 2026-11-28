import { Link } from "react-router-dom";
import AgentRun from "./agent/AgentRun.jsx";
import { newRunId } from "../lib/runs.js";
import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { motion } from "motion/react";
import {
  AlertTriangle, CheckCircle2, Download, ExternalLink, GraduationCap, Eye, FileText, MousePointerClick, Pencil, RefreshCw, Save,
  Puzzle, ShieldCheck, Sparkles, Trash2, X,
} from "lucide-react";
import { Button, Card, ErrorBox, Input, Select, TextArea } from "./ui.jsx";
import { Skeleton } from "@/components/ui/skeleton";
import { AgentChip, CompanyLogo } from "@/components/dashboard";
import { MailList } from "./GmailSync.jsx";
import { cn, formatDate, formatTime, relativeMinutes } from "@/lib/utils";
import { api } from "../api.js";

const STATUSES = ["Entdeckt", "In Vorbereitung", "Freigegeben", "Abgeschickt", "Interview", "Angebot", "Absage"];
const lines = (arr) => (arr || []).join("\n");
const fromLines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ------------------------------------------------------------------ Schlüsselwörter (Idee: Resume-Matcher)
function keywordRegex(keywords) {
  const ks = [...keywords].sort((a, b) => b.length - a.length).map(esc);
  return ks.length ? new RegExp(`(?<![\\p{L}\\d])(${ks.join("|")})(?![\\p{L}\\d])`, "giu") : null;
}

function Highlight({ text, re }) {
  if (!re || !text) return text || null;
  const parts = text.split(re);
  return parts.map((p, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded-[4px] bg-[#FFF1C2] px-0.5 text-ink">{p}</mark>
    ) : (
      p
    )
  );
}

function coverage(keywords, text) {
  const t = (text || "").toLowerCase();
  return keywords.map((k) => ({ k, hit: new RegExp(`(?<![\\p{L}\\d])${esc(k.toLowerCase())}(?![\\p{L}\\d])`, "u").test(t) }));
}

// ------------------------------------------------------------------ Editoren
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
      className={cn("w-full resize-none rounded-md border border-transparent bg-transparent px-2 py-1 leading-relaxed outline-none hover:border-line focus:border-accent-line focus:bg-accent-soft/40", props.className)}
    />
  );
}

function LetterView({ letter, job, edit, re, onChange }) {
  const set = (k, v) => onChange({ ...letter, [k]: v });
  return (
    <div className="mx-auto max-w-[720px] rounded-[16px] border border-line bg-card px-12 py-10 text-[15px] leading-relaxed text-ink shadow-[var(--shadow-card)]">
      <div className="mb-8 text-sm text-muted">{job.company}<br />{job.location}</div>
      {edit ? (
        <>
          <AutoTextArea className="font-semibold" value={letter.subject || ""} onChange={(e) => set("subject", e.target.value)} />
          <AutoTextArea className="mt-4" value={letter.salutation || ""} onChange={(e) => set("salutation", e.target.value)} />
          {(letter.paragraphs || []).map((p, i) => (
            <AutoTextArea key={i} className="mt-3 text-justify" value={p} onChange={(e) => set("paragraphs", letter.paragraphs.map((x, j) => (j === i ? e.target.value : x)))} />
          ))}
          <AutoTextArea className="mt-4" value={letter.closing || ""} onChange={(e) => set("closing", e.target.value)} />
        </>
      ) : (
        <div className="px-2">
          <p className="font-semibold"><Highlight text={letter.subject} re={re} /></p>
          <p className="mt-4">{letter.salutation}</p>
          {(letter.paragraphs || []).map((p, i) => <p key={i} className="mt-3 text-justify"><Highlight text={p} re={re} /></p>)}
          <p className="mt-4">{letter.closing}</p>
        </div>
      )}
      <p className="mt-3 px-2 text-xs text-muted">Name, Adresse und Datum werden beim Freigeben automatisch gesetzt.</p>
    </div>
  );
}

function CvView({ cv, edit, re, onChange }) {
  const set = (k, v) => onChange({ ...cv, [k]: v });
  const setItem = (sec, i, patch) => set(sec, cv[sec].map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const sections = [["experience", "Berufserfahrung", "company", "role", "bullets"], ["education", "Ausbildung", "institution", "degree", "details"]];
  return (
    <div className="space-y-4">
      <Card title="Kurzprofil">
        {edit ? <TextArea rows={3} value={cv.summary || ""} onChange={(e) => set("summary", e.target.value)} /> : <p className="text-sm leading-relaxed text-ink-2"><Highlight text={cv.summary} re={re} /></p>}
      </Card>
      {sections.map(([sec, title, head, sub, list]) => (
        <Card key={sec} title={title}>
          <div className="space-y-4">
            {(cv[sec] || []).map((e, i) => (
              <div key={i}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-semibold text-ink">{e[head]}</span>
                  <span className="num text-xs text-muted">{e.start} – {e.end}</span>
                </div>
                <div className="mb-1.5 text-sm text-muted italic">{e[sub]}</div>
                {edit ? (
                  <TextArea rows={Math.max(2, (e[list] || []).length)} value={lines(e[list])} onChange={(ev) => setItem(sec, i, { [list]: fromLines(ev.target.value) })} />
                ) : (
                  <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">{(e[list] || []).map((b, k) => <li key={k}><Highlight text={b} re={re} /></li>)}</ul>
                )}
              </div>
            ))}
          </div>
        </Card>
      ))}
      <Card title="Kenntnisse">
        <div className="space-y-2">
          {(cv.skills || []).map((s, i) =>
            edit ? (
              <div key={i} className="grid grid-cols-[140px_1fr] items-center gap-3">
                <Input value={s.category} onChange={(e) => set("skills", cv.skills.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))} />
                <Input value={(s.items || []).join(", ")} onChange={(e) => set("skills", cv.skills.map((x, j) => (j === i ? { ...x, items: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) } : x)))} />
              </div>
            ) : (
              <p key={i} className="text-sm text-ink-2"><span className="font-semibold text-ink">{s.category}: </span><Highlight text={(s.items || []).join(", ")} re={re} /></p>
            )
          )}
        </div>
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ rechte Spalte
function AutofillCard({ app, health, id }) {
  const job = app.job || {};
  const last = app.autofill?.[app.autofill.length - 1];
  const seen = health?.extension_last_seen;
  return (
    <Card title={<span className="flex items-center gap-2"><MousePointerClick size={16} className="text-[#0E7490]" /> Automatisch ausfüllen</span>}>
      {app.approved ? (
        <>
          <p className="text-sm text-ink-2">Die Chrome-Erweiterung trägt Kontaktdaten, Motivation und beide PDFs ins Bewerbungsformular ein und markiert sie grün. <b>Absenden klickst du selbst.</b></p>
          <ol className="mt-3 space-y-1.5 text-[13px] text-ink-2">
            <li className="flex gap-2"><span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-hover">1</span>Bewerbungsformular des Unternehmens öffnen</li>
            <li className="flex gap-2"><span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-hover">2</span>Cockpit-Symbol in Chrome → „Ausfüllen“</li>
            <li className="flex gap-2"><span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-hover">3</span>Prüfen, ergänzen, selbst absenden</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            {job.url && <a href={job.url} target="_blank" rel="noreferrer"><Button variant="soft" icon={ExternalLink} className="h-8 text-[13px]">Stellenanzeige öffnen</Button></a>}
            {job.id && <Link to={`/vorbereitung?job=${job.id}`}><Button variant="soft" icon={GraduationCap} className="h-8 text-[13px]">Interview vorbereiten</Button></Link>}
            <a href="http://localhost:8000/demo/bewerbungsformular" target="_blank" rel="noreferrer"><Button variant="secondary" className="h-8 text-[13px]">Demo-Formular</Button></a>
          </div>
          <div className="mt-3 rounded-[10px] bg-page px-3 py-2.5 text-[13px]">
            {last ? (
              <span className="text-ink-2">
                <CheckCircle2 size={13} className="mr-1 inline text-ok" />
                Zuletzt ausgefüllt <span className="num">{formatDate(last.at)} {formatTime(last.at)}</span> auf <b>{last.host}</b>: <span className="num">{last.filled}</span> Felder, <span className="num">{last.files}</span> PDF(s)
                {app.autofill.length > 1 && <span className="text-muted"> · insgesamt {app.autofill.length}×</span>}
              </span>
            ) : (
              <span className="text-muted">Noch nicht ausgefüllt.</span>
            )}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted">Nach der Freigabe kann die Chrome-Erweiterung das Bewerbungsformular mit diesen Unterlagen ausfüllen.</p>
      )}
      <div className="mt-3 flex items-center gap-2 text-xs text-muted">
        <Puzzle size={13} />
        {seen ? <>Erweiterung verbunden · zuletzt {relativeMinutes(seen)}</> : <>Erweiterung noch nicht erkannt – siehe README „Chrome-Erweiterung“</>}
      </div>
      {app.approved && (
        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-line-soft pt-4">
          {[["letter_pdf", "Anschreiben", "PDF"], ["letter_docx", "Anschreiben", "DOCX"], ["cv_pdf", "Lebenslauf", "PDF"], ["cv_docx", "Lebenslauf", "DOCX"]].map(([k, label, ext]) =>
            app.files?.[k] ? (
              <a key={k} href={`/api/applications/${id}/files/${k}`} className="flex items-center gap-2 rounded-[10px] border border-line px-2.5 py-2 text-[13px] text-ink-2 hover:bg-page">
                <Download size={13} className="text-muted" />{label}<span className="num ml-auto text-[11px] text-muted">{ext}</span>
              </a>
            ) : null
          )}
        </div>
      )}
    </Card>
  );
}

function FactCheck({ check, onRecheck, busy }) {
  const issues = check?.issues || [];
  return (
    <Card
      title={<span className="flex items-center gap-2"><ShieldCheck size={16} /> Fakten-Check</span>}
      action={<Button variant="ghost" icon={RefreshCw} loading={busy} className="h-8 text-xs" onClick={onRecheck}>Erneut prüfen</Button>}
    >
      {check?.error ? (
        <p className="text-sm text-warn">{check.error}</p>
      ) : check?.ok === undefined ? (
        <p className="text-sm text-muted">Noch nicht geprüft.</p>
      ) : issues.length === 0 ? (
        <div className="flex items-start gap-2 text-sm text-ok-text"><CheckCircle2 size={16} className="mt-0.5 shrink-0" />Alle Aussagen sind durch dein Profil oder die Anzeige belegt.</div>
      ) : (
        <ul className="space-y-3">
          {issues.map((it, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <AlertTriangle size={15} className={cn("mt-0.5 shrink-0", it.severity === "hoch" ? "text-err" : "text-warn")} />
              <div><div className="text-ink-2 italic">„{it.quote}“</div><div className="mt-0.5 text-muted">{it.problem}</div></div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">Ein zweiter Agent prüft den Entwurf gegen dein Profil. Die Verantwortung bleibt bei dir.</p>
    </Card>
  );
}

function KeywordCard({ cov, loading }) {
  const hits = cov.filter((c) => c.hit).length;
  return (
    <Card title="Schlüsselwörter der Anzeige" action={cov.length ? <span className="num text-sm font-semibold text-ink">{hits}/{cov.length}</span> : null}>
      {loading ? (
        <Skeleton className="h-16" />
      ) : !cov.length ? (
        <p className="text-sm text-muted">Keine Schlüsselwörter gefunden.</p>
      ) : (
        <>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-line-soft"><div className="h-full rounded-full bg-accent" style={{ width: `${(hits / cov.length) * 100}%` }} /></div>
          <div className="flex flex-wrap gap-1.5">
            {cov.map(({ k, hit }) => (
              <span key={k} className={cn("rounded-md px-2 py-0.5 text-xs font-medium", hit ? "bg-[#FFF1C2] text-ink" : "bg-chip text-muted line-through decoration-muted/40")}>{k}</span>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">Gelb = in Anschreiben/Lebenslauf enthalten (im Text markiert). Durchgestrichen = fehlt – nur ergänzen, wenn es zu deinem Profil passt.</p>
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ Panel
const TABS = [["letter", "Anschreiben"], ["cv", "Lebenslauf"], ["job", "Stelle"], ["mails", "E-Mails"], ["history", "Verlauf"]];

export default function ApplicationPanel({ id, onClose, onChanged }) {
  const open = Boolean(id);
  const [app, setApp] = useState(null);
  const [tab, setTab] = useState("letter");
  const [edit, setEdit] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [genRun, setGenRun] = useState(null); // Live-Schritte des Schreibers
  const [error, setError] = useState("");
  const [mails, setMails] = useState([]);
  const [events, setEvents] = useState([]);
  const [keywords, setKeywords] = useState(null);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    if (!id) return;
    setApp(null); setTab("letter"); setEdit(false); setDirty(false); setError(""); setKeywords(null);
    api.get(`/api/applications/${id}`).then((a) => {
      setApp(a);
      if (a.job?.id) api.get(`/api/jobs/${a.job.id}/keywords`).then((r) => setKeywords(r.keywords || [])).catch(() => setKeywords([]));
    }).catch((e) => setError(e.message));
    api.get(`/api/mail?application_id=${id}`).then(setMails).catch(() => {});
    api.get(`/api/events?limit=30&link=${encodeURIComponent(`/bewerbungen/${id}`)}`).then(setEvents).catch(() => {});
    api.get("/api/health").then(setHealth).catch(() => {});
  }, [id]);

  const re = useMemo(() => keywordRegex(keywords || []), [keywords]);
  const docText = useMemo(() => {
    if (!app?.cover_letter) return "";
    const l = app.cover_letter;
    const c = app.cv || {};
    return [l.subject, ...(l.paragraphs || []), c.summary, ...(c.experience || []).flatMap((e) => e.bullets || []), ...(c.skills || []).flatMap((s) => s.items || [])].join(" \n ");
  }, [app]);
  const cov = useMemo(() => coverage(keywords || [], docText), [keywords, docText]);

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
  const changeApp = (a) => {
    setApp(a);
    onChanged?.();
  };
  const editDoc = (patch) => {
    setApp((a) => ({ ...a, ...patch }));
    setDirty(true);
  };
  const save = async () => {
    const res = await api.put(`/api/applications/${id}`, { cover_letter: app.cover_letter, cv: app.cv });
    changeApp(res);
    setDirty(false);
    return res;
  };
  const generate = () =>
    run("generate", async () => {
      if (app.has_documents && !confirm("Unterlagen neu generieren? Deine Änderungen gehen verloren.")) return;
      const rid = newRunId();
      setGenRun(rid);
      changeApp(await api.post(`/api/applications/${id}/generate?run_id=${rid}`));
      setDirty(false);
    });
  const approve = () =>
    run("approve", async () => {
      if (dirty) await save();
      changeApp(await api.post(`/api/applications/${id}/approve`));
      setEdit(false);
    });
  const setStatus = (status) => run("status", async () => changeApp(await api.put(`/api/applications/${id}`, { status })));
  const remove = () =>
    run("delete", async () => {
      if (!confirm("Bewerbung löschen?")) return;
      await api.del(`/api/applications/${id}`);
      onChanged?.();
      onClose();
    });
  const close = () => {
    if (dirty && !confirm("Ungespeicherte Änderungen verwerfen?")) return;
    onClose();
  };

  const job = app?.job || {};

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#0F1222]/25 backdrop-blur-[1px]" />
        <Dialog.Content asChild aria-describedby={undefined}>
          <motion.div
            initial={{ x: 48, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 36 }}
            className="fixed top-0 right-0 z-50 flex h-full w-[min(1120px,94vw)] flex-col border-l border-line bg-page shadow-[-24px_0_48px_-24px_rgba(16,24,40,0.3)]"
          >
            {/* Kopf */}
            <div className="flex flex-wrap items-center gap-3 border-b border-line bg-white px-6 py-4">
              {app ? <CompanyLogo company={job.company} domain={job.domain} size={40} /> : <Skeleton className="h-10 w-10" />}
              <div className="min-w-0 flex-1">
                <Dialog.Title className="truncate text-lg font-bold text-ink">{job.company || "Bewerbung"}</Dialog.Title>
                <p className="truncate text-[13px] text-muted">{job.title} {job.location && `· ${job.location}`}</p>
              </div>
              {app && (
                <>
                  <Select className="w-40" value={app.status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </Select>
                  <Button variant="secondary" icon={Sparkles} loading={busy === "generate"} onClick={generate}>{app.has_documents ? "Neu generieren" : "Generieren"}</Button>
                  {app.has_documents && (
                    <>
                      <Button variant="secondary" icon={Save} disabled={!dirty} loading={busy === "save"} onClick={() => run("save", save)}>Speichern</Button>
                      <Button icon={CheckCircle2} loading={busy === "approve"} onClick={approve}>{app.approved ? "Erneut freigeben" : "Freigeben"}</Button>
                    </>
                  )}
                </>
              )}
              <Dialog.Close asChild>
                <button className="ml-1 rounded-[10px] p-2 text-muted hover:bg-chip hover:text-ink" aria-label="Schliessen" onClick={(e) => { e.preventDefault(); close(); }}>
                  <X size={18} />
                </button>
              </Dialog.Close>
            </div>

            {/* Inhalt */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <ErrorBox>{error}</ErrorBox>
              {!app ? (
                <div className="space-y-4 pt-2"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-96 rounded-[16px]" /></div>
              ) : (
                <div className="grid gap-5 xl:grid-cols-[1fr_330px]">
                  <div className="min-w-0">
                    <div className="mb-4 flex items-center gap-3">
                      <div className="flex rounded-[10px] border border-line bg-white p-0.5">
                        {TABS.map(([k, label]) => (
                          <button key={k} onClick={() => setTab(k)} className={cn("h-8 rounded-[8px] px-3 text-[13px] font-semibold", tab === k ? "bg-accent-soft text-accent-hover" : "text-muted hover:text-ink")}>
                            {label}
                            {k === "mails" && mails.length > 0 && <span className="num ml-1 text-xs">{mails.length}</span>}
                          </button>
                        ))}
                      </div>
                      {(tab === "letter" || tab === "cv") && app.has_documents && (
                        <button onClick={() => setEdit(!edit)} className="ml-auto inline-flex items-center gap-1.5 text-[13px] font-semibold text-accent hover:text-accent-hover">
                          {edit ? <Eye size={14} /> : <Pencil size={14} />} {edit ? "Vorschau mit Schlüsselwörtern" : "Bearbeiten"}
                        </button>
                      )}
                    </div>

                    {genRun && (
                      <AgentRun
                        runId={genRun}
                        size="large"
                        title="Unterlagen werden erstellt"
                        doneLabel="Anschreiben und Lebenslauf erstellt"
                        className="mb-4"
                      />
                    )}

                    {(tab === "letter" || tab === "cv") && !app.has_documents && busy !== "generate" ? (
                      <div className="flex flex-col items-center rounded-[16px] border border-dashed border-line bg-white px-6 py-14 text-center">
                        <FileText size={22} className="mb-3 text-accent" />
                        <h3 className="font-semibold text-ink">Noch keine Unterlagen</h3>
                        <p className="mt-1 max-w-md text-sm text-muted">Der Schreib-Agent erstellt Anschreiben und Lebenslauf – nur mit Fakten aus deinem Profil. Danach prüft ein zweiter Agent jede Aussage.</p>
                        <Button className="mt-5" icon={Sparkles} onClick={generate}>Unterlagen generieren</Button>
                      </div>
                    ) : tab === "letter" ? (
                      <LetterView letter={app.cover_letter || {}} job={job} edit={edit} re={re} onChange={(v) => editDoc({ cover_letter: v })} />
                    ) : tab === "cv" ? (
                      <CvView cv={app.cv || {}} edit={edit} re={re} onChange={(v) => editDoc({ cv: v })} />
                    ) : tab === "job" ? (
                      <Card>
                        <div className="text-sm leading-relaxed whitespace-pre-wrap text-ink-2"><Highlight text={job.description || "Keine Beschreibung verfügbar."} re={re} /></div>
                      </Card>
                    ) : tab === "mails" ? (
                      <Card>{mails.length ? <MailList mails={mails} /> : <p className="text-sm text-muted">Noch keine E-Mails zu dieser Bewerbung. Der Gmail-Sync ordnet Antworten automatisch zu.</p>}</Card>
                    ) : (
                      <Card>
                        {events.length === 0 ? (
                          <p className="text-sm text-muted">Noch keine Einträge.</p>
                        ) : (
                          <ol className="relative ml-2 border-l border-line pl-5">
                            {events.map((e) => (
                              <li key={e.id} className="relative pb-4 last:pb-0">
                                <span className="absolute top-1.5 -left-[25px] h-2.5 w-2.5 rounded-full border-2 border-white bg-accent ring-1 ring-line" />
                                <div className="flex items-center gap-2"><AgentChip agent={e.agent} /><span className="num text-xs text-muted">{formatDate(e.created_at)} {formatTime(e.created_at)}</span></div>
                                <p className="mt-1 text-[13px] text-ink-2">{e.text}</p>
                              </li>
                            ))}
                          </ol>
                        )}
                      </Card>
                    )}
                    {dirty && <p className="mt-3 text-xs text-warn">Ungespeicherte Änderungen.</p>}
                  </div>

                  <div className="space-y-4">
                    <AutofillCard app={app} health={health} id={id} />
                    {app.has_documents && <KeywordCard cov={cov} loading={keywords === null} />}
                    {app.has_documents && (
                      <FactCheck
                        check={app.fact_check}
                        busy={busy === "check"}
                        onRecheck={() => run("check", async () => { if (dirty) await save(); changeApp(await api.post(`/api/applications/${id}/check`)); })}
                      />
                    )}
                    {app.changes?.length > 0 && (
                      <Card title="Was der Agent angepasst hat">
                        <ul className="list-disc space-y-1.5 pl-4 text-sm text-ink-2">{app.changes.map((c, i) => <li key={i}>{c}</li>)}</ul>
                      </Card>
                    )}
                    <Button variant="danger" icon={Trash2} onClick={remove}>Bewerbung löschen</Button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
