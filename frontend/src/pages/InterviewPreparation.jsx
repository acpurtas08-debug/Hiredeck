// Interview-Vorbereitung: pro Stelle Briefing (mit Quellen), Fragen, Story-Bank, Lernkarten, Pitch, Checkliste.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  BookOpenCheck, Building2, CalendarDays, Check, ChevronDown, Download, ExternalLink, FileText, Lightbulb, ListChecks,
  MessageCircleQuestion, Mic, Newspaper, Play, RefreshCw, RotateCcw, Send, Sparkles, Square, Target, Trash2, Users, Volume2,
} from "lucide-react";
import PageHeader, { EmptyState } from "../components/PageHeader.jsx";
import { Button, Card, ErrorBox, Field, Input, Select } from "../components/ui.jsx";
import AgentRun from "../components/agent/AgentRun.jsx";
import { PageSkeleton } from "@/components/ui/skeleton";
import { api } from "../api.js";
import { newRunId } from "../lib/runs.js";
import { createRecognizer, recognitionSupported, speak } from "../lib/speech.js";
import { cn } from "../lib/utils.js";

const MISSING = "Nicht gefunden – im Interview nachfragen";
const GROUPS = { fit: "Fit & Motivation", cv: "Lebenslauf", technical: "Fachlich", market: "Markt" };

/** Startet eine Vorbereitung und gibt die neue/aktualisierte Vorbereitung zurück. */
export async function startPrep(jobId) {
  return api.post("/api/prep", { job_id: Number(jobId), run_id: newRunId() });
}

export default function InterviewPreparation() {
  const { id } = useParams();
  return id ? <PrepDetail id={id} /> : <PrepList />;
}

// ================================================================== Übersicht
function PrepList() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [options, setOptions] = useState([]);
  const [list, setList] = useState(null);
  const [jobId, setJobId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const create = useCallback(async (jid) => {
    setBusy(true);
    setError("");
    try {
      const p = await startPrep(jid);
      navigate(`/vorbereitung/${p.id}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }, [navigate]);

  useEffect(() => {
    api.get("/api/prep/options").then((o) => {
      setOptions(o);
      setJobId((cur) => cur || o[0]?.id || "");
    }).catch((e) => setError(e.message));
    api.get("/api/prep").then(setList).catch(() => setList([]));
  }, []);

  // Aufruf aus Radar/Bewerbung: /vorbereitung?job=12 -> vorhandene öffnen oder neu starten
  const handled = useRef(false);
  useEffect(() => {
    const jid = params.get("job");
    if (!jid || handled.current) return;
    handled.current = true;
    api.get(`/api/prep/by-job/${jid}`).then((p) => (p ? navigate(`/vorbereitung/${p.id}`, { replace: true }) : create(jid)));
  }, [params, navigate, create]);

  const groups = [...new Set(options.map((o) => o.group))];
  const remove = async (pid) => {
    if (!confirm("Vorbereitung löschen?")) return;
    await api.del(`/api/prep/${pid}`);
    setList((l) => l.filter((x) => x.id !== pid));
  };

  return (
    <>
      <PageHeader title="Interview-Vorbereitung" subtitle="Recherche mit Quellen, Top-Fragen mit Antwortskizzen aus deinem Lebenslauf, Story-Bank, Lernkarten und Pitch – pro Stelle." />
      <div className="grid gap-6 xl:grid-cols-5">
        <Card title="Neue Vorbereitung" className="xl:col-span-3">
          <div className="space-y-4">
            <ErrorBox>{error}</ErrorBox>
            <Field label="Stelle">
              <Select value={jobId} onChange={(e) => setJobId(e.target.value)}>
                {groups.map((g) => (
                  <optgroup key={g} label={g}>
                    {options.filter((o) => o.group === g).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </optgroup>
                ))}
              </Select>
            </Field>
            <div className="flex items-center justify-between rounded-lg bg-page px-4 py-3 text-sm text-ink-2">
              <span>5 Agenten: Recherche → Briefing → Faktencheck → Fragen → Story-Bank. Live sichtbar.</span>
              <Button icon={Sparkles} loading={busy} disabled={!jobId} onClick={() => create(jobId)}>Vorbereitung erstellen</Button>
            </div>
          </div>
        </Card>
        <Card title="Meine Vorbereitungen" className="xl:col-span-2">
          {list === null ? <PageSkeleton /> : list.length === 0 ? (
            <p className="text-sm text-muted">Noch keine Vorbereitung. Auch aus dem Stellen-Radar und der Bewerbung per „Interview vorbereiten“ erreichbar.</p>
          ) : (
            <div className="divide-y divide-line-soft">
              {list.map((p) => (
                <div key={p.id} className="flex items-center gap-3 py-3">
                  <Logo job={p.job} size={36} />
                  <Link to={`/vorbereitung/${p.id}`} className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-ink hover:text-accent">{p.job.company}</div>
                    <div className="truncate text-xs text-muted">{p.job.title}</div>
                  </Link>
                  {p.status === "preparing" ? <span className="text-xs text-accent">läuft …</span> : <Ring pct={p.progress_pct} size={38} />}
                  <button onClick={() => remove(p.id)} className="rounded-md p-1 text-muted hover:bg-err-bg hover:text-err" aria-label="Löschen"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}

// ================================================================== Detail
function PrepDetail({ id }) {
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(() => api.get(`/api/prep/${id}`).then(setP).catch((e) => setError(e.message)), [id]);
  useEffect(() => {
    load();
  }, [load]);

  if (!p) return error ? <ErrorBox>{error}</ErrorBox> : <PageSkeleton />;
  const data = p.data || {};
  const ready = p.status === "ready" && data.briefing;

  const setProgress = async (key, value) => {
    setP((cur) => ({ ...cur, progress: { ...cur.progress, ...(value ? { [key]: value } : {}) } }));
    if (!value) setP((cur) => { const pr = { ...cur.progress }; delete pr[key]; return { ...cur, progress: pr }; });
    const r = await api.put(`/api/prep/${id}/progress`, { key, value });
    setP((cur) => ({ ...cur, progress: r.progress, progress_pct: r.progress_pct }));
  };

  const refresh = async () => {
    if (!confirm("Recherche und Inhalte neu erstellen? Dein Fortschritt bleibt erhalten.")) return;
    setBusy("refresh");
    try {
      setP(await startPrep(p.job_id));
    } catch (e) {
      setError(e.message);
    }
    setBusy("");
  };

  const simulate = async () => {
    setBusy("sim");
    try {
      const iv = await api.post("/api/interviews", { job_id: p.job_id, language: "de", demo: true, panel: true, run_id: newRunId() });
      navigate(`/interview/${iv.id}`);
    } catch (e) {
      setError(e.message);
      setBusy("");
    }
  };

  return (
    <>
      <PrepHeader p={p} onDate={(d) => api.put(`/api/prep/${id}/date`, { interview_date: d }).then(load)}>
        <Button variant="secondary" icon={RefreshCw} loading={busy === "refresh"} disabled={p.status === "preparing"} onClick={refresh}>Aktualisieren</Button>
        {ready && (
          <a href={`/api/prep/${id}/pdf`}>
            <Button variant="secondary" icon={Download}>Als PDF</Button>
          </a>
        )}
        <Button icon={Play} loading={busy === "sim"} onClick={simulate}>Jetzt simulieren</Button>
      </PrepHeader>

      <div className="space-y-5">
        <ErrorBox>{error || (p.status === "error" && `Vorbereitung fehlgeschlagen: ${p.error}`)}</ErrorBox>
        {p.run_id && (
          <AgentRun
            runId={p.run_id}
            size="large"
            title={`Interview-Vorbereitung für ${p.job.company}`}
            doneLabel="Recherche und Vorbereitung abgeschlossen"
            onDone={load}
            onError={load}
            className={p.status === "preparing" ? "mx-auto max-w-2xl" : ""}
          />
        )}
        {ready && <Bento data={data} progress={p.progress || {}} setProgress={setProgress} prepId={id} company={p.job.company} />}
      </div>
    </>
  );
}

function PrepHeader({ p, onDate, children }) {
  const days = p.interview_date ? Math.ceil((new Date(p.interview_date) - new Date(new Date().toDateString())) / 86400000) : null;
  return (
    <div className="mb-5 flex flex-wrap items-center gap-5 rounded-[var(--radius-card)] border border-line bg-card px-6 py-5 shadow-[var(--shadow-card)]">
      <Logo job={p.job} size={56} />
      <div className="min-w-0 flex-1 basis-[320px]">
        <div className="label-caps">Interview-Vorbereitung</div>
        <h1 className="mt-1 truncate text-[26px] leading-tight font-bold tracking-[-0.02em] text-ink">{p.job.company}</h1>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
          <span className="truncate">{p.job.title}</span>
          {p.job.match_score != null && <span className="num rounded-md bg-accent-soft px-1.5 py-0.5 text-xs font-semibold text-accent-hover">Match {p.job.match_score}</span>}
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-[12px] border border-line bg-page px-3.5 py-2.5">
        <CalendarDays size={18} className="text-accent" />
        <div>
          <div className="text-[11px] text-muted">Interview-Termin</div>
          <input
            type="date"
            value={p.interview_date || ""}
            onChange={(e) => onDate(e.target.value)}
            className="num bg-transparent text-sm font-semibold text-ink outline-none"
          />
          {days != null && (
            <div className={cn("num text-xs font-semibold", days <= 2 ? "text-warn" : "text-ok-text")}>
              {days > 1 ? `noch ${days} Tage` : days === 1 ? "morgen" : days === 0 ? "heute" : "vorbei"}
            </div>
          )}
          {!p.interview_date && p.gmail_invite && (
            <div className="max-w-[200px] truncate text-[11px] text-accent" title={p.gmail_invite.subject}>
              Einladung per Gmail: {p.gmail_invite.received_at?.slice(0, 16)}
            </div>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Ring pct={p.progress_pct} size={60} />
        <div className="text-xs text-muted">Vorbereitung</div>
      </div>
      <div className="flex w-full flex-wrap justify-end gap-2 border-t border-line-soft pt-4">{children}</div>
    </div>
  );
}

// ================================================================== Bento
function Bento({ data, progress, setProgress, prepId, company }) {
  const b = data.briefing || {};
  const src = useMemo(() => Object.fromEntries((data.sources || []).map((s) => [s.id, s])), [data.sources]);
  const cards = [
    { span: "lg:col-span-7", el: <BriefingCard b={b} src={src} fc={data.factcheck} company={company} /> },
    { span: "lg:col-span-5", el: <NewsCard news={b.news} src={src} /> },
    { span: "lg:col-span-6", el: <RoleCard b={b} src={src} /> },
    { span: "lg:col-span-6", el: <FitCard fit={data.fit} /> },
    { span: "lg:col-span-12", el: <QuestionsCard questions={data.questions} progress={progress} setProgress={setProgress} prepId={prepId} /> },
    { span: "lg:col-span-7", el: <StoriesCard stories={data.stories} progress={progress} setProgress={setProgress} /> },
    { span: "lg:col-span-5", el: <PitchCard pitch={data.pitch} /> },
    { span: "lg:col-span-12", el: <FlashcardsCard cards={data.flashcards} progress={progress} setProgress={setProgress} /> },
    { span: "lg:col-span-6", el: <AskCard ask={data.ask} /> },
    { span: "lg:col-span-6", el: <ChecklistCard cl={data.checklist} progress={progress} setProgress={setProgress} /> },
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {cards.map((c, i) => (
        <motion.div
          key={i}
          className={c.span}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: i * 0.06, ease: "easeOut" }}
        >
          {c.el}
        </motion.div>
      ))}
    </div>
  );
}

function Tile({ icon: Icon, title, action, children, className }) {
  return (
    <div className={cn("h-full rounded-[var(--radius-card)] border border-line bg-card shadow-[var(--shadow-card)]", className)}>
      <div className="flex items-center gap-2 border-b border-line-soft px-5 py-3">
        {Icon && <Icon size={16} className="text-accent" />}
        <h2 className="flex-1 text-[15px] font-bold text-ink">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function SourceChip({ id, src }) {
  if (id === "allgemein") return <span className="ml-1 rounded bg-chip px-1.5 py-0.5 text-[10px] text-muted">allgemein</span>;
  const s = src[id];
  if (!s) return null;
  const label = s.id === "S0" ? "Anzeige" : s.domain;
  return (
    <a
      href={s.url || undefined}
      target="_blank"
      rel="noreferrer"
      title={`${s.title}${s.date ? ` · ${s.date}` : s.retrieved ? ` · abgerufen ${s.retrieved}` : ""}`}
      className="ml-1 inline-flex translate-y-[-1px] items-center gap-1 rounded-full bg-chip px-1.5 py-0.5 align-middle text-[10px] text-ink-2 hover:bg-accent-soft hover:text-accent"
    >
      {s.domain && <img src={`https://www.google.com/s2/favicons?domain=${s.domain}&sz=32`} alt="" className="h-3 w-3" />}
      {label}
      {s.date && <span className="num text-muted">{s.date.slice(0, 7)}</span>}
    </a>
  );
}

function Facts({ items, src }) {
  if (!items?.length) return <p className="text-[13px] text-muted italic">{MISSING}</p>;
  return (
    <ul className="space-y-1.5 text-[13.5px] leading-relaxed text-ink-2">
      {items.map((f, i) => (
        <li key={i}>
          {f.text}
          <SourceChip id={f.src} src={src} />
        </li>
      ))}
    </ul>
  );
}

function Sub({ children }) {
  return <h3 className="label-caps mt-4 mb-1.5 first:mt-0">{children}</h3>;
}

function BriefingCard({ b, src, fc, company }) {
  return (
    <Tile
      icon={Building2}
      title="Firmen-Briefing"
      action={fc?.checked ? <span className="text-[11px] text-muted" title={(fc.removed || []).map((r) => `${r.text} – ${r.reason}`).join("\n")}>Faktencheck: {fc.checked - (fc.removed?.length || 0)}/{fc.checked} belegt</span> : null}
    >
      <Sub>Geschäftsmodell</Sub>
      <Facts items={b.business_model} src={src} />
      <Sub>Grösse & Standorte</Sub>
      <Facts items={b.size_locations} src={src} />
      {b.key_figures?.length > 0 && (
        <>
          <Sub>Kennzahlen</Sub>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {b.key_figures.map((k, i) => (
              <div key={i} className="rounded-[12px] bg-tile px-3 py-2">
                <div className="text-[11px] text-muted">{k.label}</div>
                <div className="num text-sm font-semibold text-ink">{k.value}</div>
                <SourceChip id={k.src} src={src} />
              </div>
            ))}
          </div>
        </>
      )}
      <Sub>Positionierung</Sub>
      <Facts items={b.positioning} src={src} />
      <Sub>Wettbewerber</Sub>
      <Facts items={b.competitors} src={src} />
      <Sub>Kultur & Werte</Sub>
      <Facts items={b.culture} src={src} />
      {company && <p className="mt-4 text-[11px] text-muted">Nur Aussagen mit Quelle. Was der Faktencheck nicht belegen konnte, wurde entfernt.</p>}
    </Tile>
  );
}

function NewsCard({ news, src }) {
  return (
    <Tile icon={Newspaper} title="Aktuelles & Deals">
      {!news?.length ? (
        <p className="text-[13px] text-muted italic">{MISSING}</p>
      ) : (
        <ol className="relative space-y-4 border-l border-line pl-4">
          {news.map((n, i) => (
            <li key={i} className="relative">
              <span className="absolute top-1.5 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-card bg-accent" />
              <div className="num text-[11px] text-muted">{n.date || "ohne Datum"}</div>
              <div className="text-[13.5px] font-semibold text-ink">
                {n.title}
                <SourceChip id={n.src} src={src} />
              </div>
              <div className="text-[13px] text-ink-2">{n.summary}</div>
              {n.talk_hint && (
                <div className="mt-1.5 flex gap-1.5 rounded-lg bg-accent-soft px-2.5 py-1.5 text-[12px] text-accent-hover">
                  <Lightbulb size={13} className="mt-0.5 shrink-0" /> {n.talk_hint.replace(/^Darüber könntest du sprechen:\s*/i, "")}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </Tile>
  );
}

function RoleCard({ b, src }) {
  return (
    <Tile icon={Users} title="Abteilung & Rolle">
      <Sub>Was das Team macht</Sub>
      <Facts items={b.team} src={src} />
      {b.tasks?.length > 0 && (
        <>
          <Sub>Typische Aufgaben</Sub>
          <ul className="list-disc space-y-1 pl-5 text-[13.5px] text-ink-2">{b.tasks.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </>
      )}
      {b.process?.rounds?.length > 0 && (
        <>
          <Sub>So läuft der Prozess meist ab <SourceChip id={b.process.src || "allgemein"} src={src} /></Sub>
          <ol className="space-y-1.5">
            {b.process.rounds.map((r, i) => (
              <li key={i} className="flex gap-2.5 text-[13px]">
                <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">{i + 1}</span>
                <span><b className="text-ink">{r.name}</b> <span className="text-ink-2">– {r.format}</span></span>
              </li>
            ))}
          </ol>
        </>
      )}
      {b.looking_for?.length > 0 && (
        <>
          <Sub>Was gesucht wird</Sub>
          <div className="flex flex-wrap gap-1.5">{b.looking_for.map((t, i) => <span key={i} className="rounded-md bg-chip px-2 py-0.5 text-[12px] text-ink-2">{t}</span>)}</div>
        </>
      )}
    </Tile>
  );
}

function FitCard({ fit }) {
  return (
    <Tile icon={Target} title="Deine Passung">
      <div className="space-y-2.5">
        {(fit?.strengths || []).map((s, i) => (
          <div key={i} className="rounded-[12px] border border-ok-track bg-ok-bg/60 px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ok-text"><Check size={14} /> {s.title}</div>
            <div className="mt-0.5 text-[13px] text-ink-2">{s.evidence}</div>
            <div className="text-[12px] text-muted">{s.link}</div>
          </div>
        ))}
        {(fit?.gaps || []).map((g, i) => (
          <div key={i} className="rounded-[12px] border border-warn-track bg-warn-bg/60 px-3.5 py-2.5">
            <div className="text-[13.5px] font-semibold text-warn">Mögliche Schwachstelle: {g.gap}</div>
            <div className="mt-0.5 text-[13px] text-ink-2"><b>Gegenstrategie:</b> {g.strategy}</div>
          </div>
        ))}
      </div>
    </Tile>
  );
}

// ---------------------------------------------------------------- Fragen + Üben
function QuestionsCard({ questions = [], progress, setProgress, prepId }) {
  const [group, setGroup] = useState("all");
  const [open, setOpen] = useState(null);
  const shown = questions.filter((q) => group === "all" || q.group === group);
  const done = questions.filter((q) => progress[`q:${q.id}`]).length;
  return (
    <Tile
      icon={MessageCircleQuestion}
      title={`Top-${questions.length}-Fragen`}
      action={<span className="num text-xs text-muted">{done}/{questions.length} sitzen</span>}
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        {[["all", "Alle"], ...Object.entries(GROUPS)].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setGroup(k)}
            className={cn("rounded-full px-3 py-1 text-[12px] font-medium transition", group === k ? "bg-accent text-white" : "bg-chip text-ink-2 hover:bg-accent-soft")}
          >
            {label} {k !== "all" && <span className="num opacity-70">{questions.filter((q) => q.group === k).length}</span>}
          </button>
        ))}
      </div>
      <div className="divide-y divide-line-soft">
        {shown.map((q) => {
          const isOpen = open === q.id;
          const ok = progress[`q:${q.id}`];
          return (
            <div key={q.id} className="py-2">
              <div className="flex items-start gap-3">
                <button
                  onClick={() => setProgress(`q:${q.id}`, ok ? null : true)}
                  className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition", ok ? "border-ok bg-ok text-white" : "border-line hover:border-accent")}
                  aria-label="Frage sitzt"
                >
                  {ok && <Check size={13} />}
                </button>
                <button onClick={() => setOpen(isOpen ? null : q.id)} className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left">
                  <span className={cn("text-[14px] font-medium", ok ? "text-muted" : "text-ink")}>
                    <span className="mr-2 rounded bg-chip px-1.5 py-0.5 text-[10px] font-semibold text-muted uppercase">{GROUPS[q.group]}</span>
                    {q.q}
                  </span>
                  <ChevronDown size={16} className={cn("mt-0.5 shrink-0 text-muted transition", isOpen && "rotate-180")} />
                </button>
              </div>
              {isOpen && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-2 ml-8 space-y-2">
                  <div className="rounded-[12px] bg-tile px-3.5 py-2.5">
                    <div className="label-caps mb-1">Antwortskizze aus deinen Erfahrungen</div>
                    <ul className="list-disc space-y-0.5 pl-4 text-[13px] text-ink-2">
                      {(q.sketch || "").split(" · ").filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}
                    </ul>
                  </div>
                  {q.watch && <div className="text-[12.5px] text-warn"><b>Darauf achten:</b> {q.watch}</div>}
                  <Practice q={q} prepId={prepId} />
                </motion.div>
              )}
            </div>
          );
        })}
      </div>
    </Tile>
  );
}

function Practice({ q, prepId }) {
  const [state, setState] = useState("idle"); // idle | rec | sending | done
  const [text, setText] = useState("");
  const [fb, setFb] = useState(null);
  const [err, setErr] = useState("");
  const rec = useRef(null);
  useEffect(() => () => rec.current?.stop(), []);

  const start = () => {
    setFb(null);
    setErr("");
    setText("");
    rec.current = createRecognizer({ language: "de", onText: (f, i) => setText(`${f} ${i}`.trim()), onError: setErr });
    rec.current?.start();
    setState("rec");
  };
  const send = async (answer) => {
    rec.current?.stop();
    const a = (answer || "").trim();
    if (a.length < 5) {
      setState("idle");
      return setErr("Zu kurz – nochmal versuchen.");
    }
    setState("sending");
    try {
      setFb(await api.post(`/api/prep/${prepId}/practice`, { question: q.q, sketch: q.sketch, answer: a }));
      setState("done");
    } catch (e) {
      setErr(e.message);
      setState("idle");
    }
  };

  return (
    <div className="rounded-[12px] border border-accent-line bg-accent-soft/50 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {state === "rec" ? (
          <Button icon={Square} className="h-8 text-xs" onClick={() => setTimeout(() => send(rec.current?.text() || text), 350)}>Fertig – Feedback holen</Button>
        ) : (
          <Button variant="secondary" icon={Mic} className="h-8 text-xs" disabled={!recognitionSupported() || state === "sending"} loading={state === "sending"} onClick={start}>
            {state === "done" ? "Nochmal üben" : "Üben (Mikrofon)"}
          </Button>
        )}
        {state === "rec" && <span className="flex items-center gap-1.5 text-[12px] text-accent-hover"><span className="h-2 w-2 animate-pulse rounded-full bg-err" /> Aufnahme läuft – antworte laut</span>}
        {state !== "rec" && (
          <form className="flex min-w-[220px] flex-1 items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="… oder Antwort tippen" className="h-8 text-[13px]" />
            <Button variant="ghost" icon={Send} className="h-8 text-xs" type="submit" disabled={state === "sending"} />
          </form>
        )}
      </div>
      {state === "rec" && text && <p className="mt-2 text-[13px] text-ink-2">{text}</p>}
      {err && <p className="mt-1.5 text-[12px] text-err">{err}</p>}
      {fb && (
        <div className="mt-2.5 grid gap-2 md:grid-cols-[auto_1fr]">
          <div className={cn("num flex h-12 w-12 items-center justify-center rounded-full text-base font-bold", fb.score >= 5 ? "bg-ok-bg text-ok-text" : fb.score >= 4 ? "bg-warn-bg text-warn" : "bg-err-bg text-err")}>
            {String(fb.score).replace(".", ",")}
          </div>
          <div className="space-y-1 text-[13px]">
            <div><b className="text-ok-text">Gut:</b> {fb.good}</div>
            <div><b className="text-warn">Besser:</b> {fb.improve}</div>
            {fb.missing?.filter(Boolean).length > 0 && <div className="text-muted">Gefehlt: {fb.missing.filter(Boolean).join(" · ")}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Story-Bank, Pitch
function StoriesCard({ stories = [], progress, setProgress }) {
  const [open, setOpen] = useState(stories[0]?.id);
  return (
    <Tile icon={BookOpenCheck} title="Story-Bank (STAR)">
      <div className="space-y-2">
        {stories.map((s) => {
          const ok = progress[`s:${s.id}`];
          return (
            <div key={s.id} className="rounded-[12px] border border-line">
              <button onClick={() => setOpen(open === s.id ? null : s.id)} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left">
                <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center rounded-full", ok ? "bg-ok text-white" : "bg-chip text-muted")}><Check size={12} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-ink">{s.title}</span>
                  <span className="block truncate text-[12px] text-muted">{s.station}</span>
                </span>
                <ChevronDown size={16} className={cn("text-muted transition", open === s.id && "rotate-180")} />
              </button>
              {open === s.id && (
                <div className="space-y-1.5 border-t border-line-soft px-3.5 py-3 text-[13px]">
                  {[["S", "Situation", s.situation], ["T", "Aufgabe", s.task], ["A", "Handlung", s.action], ["R", "Ergebnis", s.result]].map(([k, l, v]) => (
                    <div key={k} className="flex gap-2.5">
                      <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded bg-accent-soft text-[11px] font-bold text-accent">{k}</span>
                      <span><b className="text-ink">{l}:</b> <span className="text-ink-2">{v}</span></span>
                    </div>
                  ))}
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-tile px-2.5 py-1.5 text-[12px] text-muted">
                    <span>Passt zu: „{s.question}“</span>
                    <button onClick={() => setProgress(`s:${s.id}`, ok ? null : true)} className="shrink-0 font-semibold text-accent">{ok ? "Geübt ✓" : "Als geübt markieren"}</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Tile>
  );
}

function PitchCard({ pitch = {} }) {
  const [len, setLen] = useState("s30");
  const [playing, setPlaying] = useState(false);
  const stop = useRef(null);
  useEffect(() => () => stop.current?.(), []);
  const text = pitch[len] || "";
  const toggle = () => {
    if (playing) {
      stop.current?.();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    stop.current = speak(text, { language: "de", rate: 1.05, onEnd: () => setPlaying(false) });
  };
  return (
    <Tile
      icon={Sparkles}
      title="Elevator Pitch"
      action={
        <div className="flex rounded-lg bg-chip p-0.5 text-[12px]">
          {[["s30", "30 s"], ["s60", "60 s"]].map(([k, l]) => (
            <button key={k} onClick={() => setLen(k)} className={cn("rounded-md px-2.5 py-1 font-medium", len === k ? "bg-white text-accent shadow-sm" : "text-muted")}>{l}</button>
          ))}
        </div>
      }
    >
      <p className="text-[14px] leading-relaxed text-ink-2">{text || MISSING}</p>
      <div className="mt-4 flex items-center justify-between">
        <span className="num text-[11px] text-muted">{text.split(/\s+/).filter(Boolean).length} Wörter</span>
        <Button variant="secondary" icon={playing ? Square : Volume2} className="h-8 text-xs" disabled={!text} onClick={toggle}>{playing ? "Stopp" : "Vorlesen"}</Button>
      </div>
    </Tile>
  );
}

// ---------------------------------------------------------------- Lernkarten mit 3D-Flip
function FlashcardsCard({ cards = [], progress, setProgress }) {
  const known = cards.filter((c) => progress[`f:${c.id}`] === "known").length;
  return (
    <Tile icon={FileText} title="Fachkarten" action={<span className="num text-xs text-muted">{known}/{cards.length} kann ich</span>}>
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => <FlipCard key={c.id} c={c} state={progress[`f:${c.id}`]} onMark={(v) => setProgress(`f:${c.id}`, v)} />)}
      </div>
    </Tile>
  );
}

function FlipCard({ c, state, onMark }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="h-48 [perspective:1000px]">
      <motion.div
        className="relative h-full w-full cursor-pointer [transform-style:preserve-3d]"
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.55, ease: [0.4, 0.2, 0.2, 1] }}
        onClick={() => setFlipped(!flipped)}
      >
        <div className={cn(
          "absolute inset-0 flex flex-col rounded-[14px] border p-4 [backface-visibility:hidden]",
          state === "known" ? "border-ok-track bg-ok-bg/50" : state === "again" ? "border-warn-track bg-warn-bg/50" : "border-line bg-[linear-gradient(160deg,#ffffff,#f3f4ff)]",
        )}>
          <span className="label-caps text-[10px]">{c.topic}</span>
          <p className="mt-2 flex-1 text-[14px] font-semibold text-ink">{c.front}</p>
          <span className="flex items-center gap-1 text-[11px] text-muted"><RotateCcw size={11} /> umdrehen</span>
        </div>
        <div className="absolute inset-0 flex flex-col rounded-[14px] border border-accent-line bg-card p-4 [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <p className="flex-1 overflow-auto text-[12.5px] leading-relaxed text-ink-2">{c.back}</p>
          <div className="mt-2 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => { onMark(state === "known" ? null : "known"); setFlipped(false); }} className={cn("flex-1 rounded-md py-1 text-[12px] font-semibold", state === "known" ? "bg-ok text-white" : "bg-ok-bg text-ok-text")}>Kann ich</button>
            <button onClick={() => { onMark(state === "again" ? null : "again"); setFlipped(false); }} className={cn("flex-1 rounded-md py-1 text-[12px] font-semibold", state === "again" ? "bg-warn text-white" : "bg-warn-bg text-warn")}>Nochmal</button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------- Rückfragen, Checkliste
function AskCard({ ask = [] }) {
  return (
    <Tile icon={MessageCircleQuestion} title="Fragen an den Interviewer">
      <ol className="space-y-2.5">
        {ask.map((a, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="num flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">{i + 1}</span>
            <span className="text-[13.5px]">
              <span className="font-medium text-ink">{a.q}</span>
              {a.why && <span className="block text-[12px] text-muted">{a.why}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Tile>
  );
}

function ChecklistCard({ cl = {}, progress, setProgress }) {
  const sections = [["documents", "Unterlagen"], ["read_before", "Vorher nochmal lesen"], ["other", "Sonstiges"]];
  return (
    <Tile icon={ListChecks} title="Checkliste für den Tag">
      {cl.dress && <div className="mb-3 rounded-[12px] bg-tile px-3.5 py-2.5 text-[13px] text-ink-2"><b className="text-ink">Kleidung:</b> {cl.dress}</div>}
      {sections.map(([k, label]) => (cl[k] || []).length > 0 && (
        <div key={k} className="mb-3 last:mb-0">
          <Sub>{label}</Sub>
          {(cl[k] || []).map((item, i) => {
            const key = `c:${k}:${i}`;
            const ok = progress[key];
            return (
              <label key={i} className="flex cursor-pointer items-start gap-2.5 py-1 text-[13.5px]">
                <input type="checkbox" checked={Boolean(ok)} onChange={() => setProgress(key, ok ? null : true)} className="mt-1 accent-[var(--color-accent)]" />
                <span className={ok ? "text-muted line-through" : "text-ink-2"}>{item}</span>
              </label>
            );
          })}
        </div>
      ))}
    </Tile>
  );
}

// ---------------------------------------------------------------- kleine Bausteine
function Logo({ job, size = 40 }) {
  const [failed, setFailed] = useState(false);
  const domain = job?.domain;
  return (
    <div className="flex shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-line bg-white" style={{ width: size, height: size }}>
      {domain && !failed ? (
        <img src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`} alt="" onError={() => setFailed(true)} style={{ width: size * 0.6, height: size * 0.6 }} />
      ) : (
        <span className="font-bold text-accent" style={{ fontSize: size * 0.4 }}>{(job?.company || "?")[0]}</span>
      )}
    </div>
  );
}

function Ring({ pct = 0, size = 48 }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} title={`Vorbereitung ${pct} %`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--color-line)" strokeWidth="5" fill="none" />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} stroke="url(#ringgrad)" strokeWidth="5" fill="none" strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - (c * pct) / 100 }} transition={{ duration: 0.8 }}
        />
        <defs>
          <linearGradient id="ringgrad" x1="0" x2="1"><stop offset="0%" stopColor="#6366F1" /><stop offset="100%" stopColor="#22D3EE" /></linearGradient>
        </defs>
      </svg>
      <span className="num absolute inset-0 flex items-center justify-center font-semibold text-ink" style={{ fontSize: size * 0.24 }}>{pct}%</span>
    </div>
  );
}

