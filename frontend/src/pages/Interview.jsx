import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle, BookOpen, CheckCircle2, ExternalLink, Eye, EyeOff, FileText, Loader2, Mic, Play, Search, Trash2, Users,
} from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import Avatar from "../components/Avatar.jsx";
import { Button, Card, ErrorBox, Field, Select } from "../components/ui.jsx";
import { api } from "../api.js";
import { recognitionSupported } from "../lib/speech.js";

function Segmented({ options, value, onChange }) {
  return (
    <div className="flex rounded-lg bg-slate-100 p-1 text-sm font-medium">
      {options.map(([v, label]) => (
        <button
          key={String(v)}
          type="button"
          onClick={() => onChange(v)}
          className={`flex-1 rounded-md px-3 py-1.5 transition ${value === v ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function GradeBadge({ grade }) {
  if (grade == null) return null;
  const cls = grade >= 5 ? "bg-emerald-100 text-emerald-700" : grade >= 4 ? "bg-amber-100 text-amber-700" : "bg-rose-100 text-rose-700";
  return <span className={`rounded-md px-2 py-0.5 text-sm font-semibold ${cls}`}>{grade.toFixed(1)}</span>;
}

// ------------------------------------------------------------------ Setup + Liste
export default function Interview() {
  const navigate = useNavigate();
  const [options, setOptions] = useState([]);
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ job_id: "", language: "de", demo: true, panel: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/api/interviews/options").then((o) => {
      setOptions(o);
      if (o.length) setForm((f) => ({ ...f, job_id: o[0].id }));
    }).catch((e) => setError(e.message));
    api.get("/api/interviews").then(setList).catch(() => {});
  }, []);

  const groups = [...new Set(options.map((o) => o.group))];

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const iv = await api.post("/api/interviews", { ...form, job_id: Number(form.job_id) });
      navigate(`/interview/${iv.id}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  const remove = async (id) => {
    if (!confirm("Interview löschen?")) return;
    await api.del(`/api/interviews/${id}`);
    setList((l) => l.filter((x) => x.id !== id));
  };

  return (
    <>
      <PageHeader title="Interview-Simulator" subtitle="Vier Agenten: Recherche → Planung → Interviewer (live, per Sprache) → Bewertung mit Bericht." />
      <div className="grid gap-6 p-8 xl:grid-cols-5">
        <div className="space-y-6 xl:col-span-3">
          <Card title="Neues Interview">
            <div className="space-y-5">
              <ErrorBox>{error}</ErrorBox>
              <Field label="Stelle">
                <Select value={form.job_id} onChange={(e) => setForm({ ...form, job_id: e.target.value })}>
                  {groups.map((g) => (
                    <optgroup key={g} label={g}>
                      {options.filter((o) => o.group === g).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </Select>
              </Field>
              <div className="grid gap-4 md:grid-cols-3">
                <Field label="Sprache">
                  <Segmented options={[["de", "Deutsch"], ["en", "English"]]} value={form.language} onChange={(v) => setForm({ ...form, language: v })} />
                </Field>
                <Field label="Dauer">
                  <Segmented options={[[true, "Demo · 9 Min"], [false, "Voll · 45 Min"]]} value={form.demo} onChange={(v) => setForm({ ...form, demo: v })} />
                </Field>
                <Field label="Interviewer">
                  <Segmented options={[[false, "Einzeln"], [true, "Panel (2)"]]} value={form.panel} onChange={(v) => setForm({ ...form, panel: v })} />
                </Field>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-600">
                <span>Recherche und Planung dauern ca. 30–90 Sekunden.</span>
                <Button icon={Search} loading={busy} disabled={!form.job_id} onClick={create}>
                  Interview vorbereiten
                </Button>
              </div>
            </div>
          </Card>

          <Card title="Bisherige Interviews">
            {list.length === 0 ? (
              <p className="text-sm text-slate-500">Noch keine Interviews.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {list.map((iv) => (
                  <div key={iv.id} className="flex items-center gap-4 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-800">{iv.company}</div>
                      <div className="truncate text-slate-500">
                        {new Date(iv.created_at).toLocaleDateString("de-CH")} · {iv.language.toUpperCase()} · {iv.demo ? "Demo" : "Voll"} · {iv.panel ? "Panel" : "Einzel"}
                      </div>
                    </div>
                    <GradeBadge grade={iv.grade} />
                    {iv.status === "finished" ? (
                      <Link to={`/interview/${iv.id}/bericht`} className="text-indigo-600 hover:underline">
                        Bericht
                      </Link>
                    ) : (
                      <Link to={`/interview/${iv.id}`} className="text-indigo-600 hover:underline">
                        {iv.status === "preparing" ? "Vorbereitung" : iv.status === "ready" || iv.status === "running" ? "Öffnen" : iv.status}
                      </Link>
                    )}
                    <button onClick={() => remove(iv.id)} className="text-slate-300 hover:text-rose-500">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6 xl:col-span-2">
          <Card>
            <div className="flex items-center justify-center gap-2 py-2">
              <Avatar gender="f" size={110} />
              <Avatar gender="m" size={110} />
            </div>
            <ul className="mt-4 space-y-2 text-sm text-slate-600">
              <li className="flex gap-2"><Search size={16} className="mt-0.5 shrink-0 text-indigo-500" /> <b>Recherche-Agent</b> durchsucht das Web nach Unternehmen, News und typischen Fragen.</li>
              <li className="flex gap-2"><BookOpen size={16} className="mt-0.5 shrink-0 text-indigo-500" /> <b>Planungs-Agent</b> erfindet die Interviewer und plant 7 Phasen.</li>
              <li className="flex gap-2"><Users size={16} className="mt-0.5 shrink-0 text-indigo-500" /> <b>Interviewer-Agent</b> führt das Gespräch live, eine Frage pro Runde, hakt nach.</li>
              <li className="flex gap-2"><FileText size={16} className="mt-0.5 shrink-0 text-indigo-500" /> <b>Bewertungs-Agent</b> bewertet still jede Antwort und schreibt den Bericht.</li>
            </ul>
          </Card>
          <Card title="Technik-Check">
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                {recognitionSupported() ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertTriangle size={16} className="text-amber-500" />}
                Spracherkennung {recognitionSupported() ? "verfügbar" : "nicht verfügbar – bitte Google Chrome verwenden (Textfeld geht immer)"}
              </div>
              <div className="flex items-center gap-2">
                {window.speechSynthesis ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertTriangle size={16} className="text-amber-500" />}
                Sprachausgabe {window.speechSynthesis ? "verfügbar" : "nicht verfügbar"}
              </div>
              <div className="flex items-center gap-2 text-slate-500">
                <Mic size={16} /> Mikrofonzugriff wird beim Start abgefragt. Headset empfohlen.
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ Vorbereitung / Briefing
const STEPS = ["Stellenanzeige laden", "Recherche-Agent", "Planungs-Agent", "Bereit"];

function stepIndex(text = "") {
  if (text.startsWith("Bereit")) return 3;
  if (text.startsWith("Planungs")) return 2;
  if (text.startsWith("Recherche") || text.startsWith("Research")) return 1;
  return 0;
}

function List({ items }) {
  if (!items?.length) return null;
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}

export function InterviewPrep() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [iv, setIv] = useState(null);
  const [error, setError] = useState("");
  const [showQuestions, setShowQuestions] = useState(false);

  useEffect(() => {
    let timer;
    const load = async () => {
      try {
        const d = await api.get(`/api/interviews/${id}`);
        setIv(d);
        if (d.status === "preparing") timer = setTimeout(load, 2000);
      } catch (e) {
        setError(e.message);
      }
    };
    load();
    return () => clearTimeout(timer);
  }, [id]);

  if (!iv) return <div className="p-8">{error ? <ErrorBox>{error}</ErrorBox> : <p className="text-sm text-slate-500">Lade …</p>}</div>;

  const r = iv.research || {};
  const plan = iv.plan || {};
  const job = iv.job || {};

  return (
    <>
      <PageHeader title={job.company} subtitle={`${job.title} · ${iv.language === "de" ? "Deutsch" : "English"} · ${iv.demo ? "Demo (9 Min)" : "Voll (45 Min)"} · ${iv.panel ? "Panel" : "Einzel"}`}>
        {iv.status === "ready" || iv.status === "running" ? (
          <Button icon={Play} onClick={() => navigate(`/interview/${id}/raum`)}>
            Interview-Raum betreten
          </Button>
        ) : iv.status === "finished" ? (
          <Link to={`/interview/${id}/bericht`}>
            <Button icon={FileText}>Bericht ansehen</Button>
          </Link>
        ) : null}
      </PageHeader>

      <div className="space-y-6 p-8">
        <ErrorBox>{error || (iv.status === "error" && `Vorbereitung fehlgeschlagen: ${iv.error}`)}</ErrorBox>

        {iv.status === "preparing" && (
          <Card>
            <div className="py-6">
              <div className="flex items-center justify-between">
                {STEPS.map((s, i) => {
                  const cur = stepIndex(iv.prep_step);
                  return (
                    <div key={s} className="flex flex-1 items-center">
                      <div className="flex flex-col items-center gap-2">
                        <div
                          className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold ${
                            i < cur ? "bg-emerald-500 text-white" : i === cur ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-400"
                          }`}
                        >
                          {i < cur ? <CheckCircle2 size={18} /> : i === cur ? <Loader2 size={18} className="animate-spin" /> : i + 1}
                        </div>
                        <span className={`text-xs ${i === cur ? "font-semibold text-slate-800" : "text-slate-500"}`}>{s}</span>
                      </div>
                      {i < STEPS.length - 1 && <div className={`mx-2 mb-6 h-0.5 flex-1 ${i < cur ? "bg-emerald-400" : "bg-slate-200"}`} />}
                    </div>
                  );
                })}
              </div>
              <p className="mt-6 text-center text-sm text-slate-600">{iv.prep_step}</p>
            </div>
          </Card>
        )}

        {plan.interviewers && (
          <div className="grid gap-6 xl:grid-cols-3">
            <div className="space-y-6 xl:col-span-2">
              <Card title={<span className="flex items-center gap-2"><Search size={16} /> Research-Briefing</span>} action={<span className="text-xs text-slate-400">{r.search_hits ?? 0} Suchtreffer ausgewertet</span>}>
                <div className="space-y-5 text-sm leading-relaxed text-slate-700">
                  {[["Unternehmen", r.company_overview], ["Geschäftsmodell", r.business_model], ["Team & Rolle", r.team_and_role], ["Kultur", r.culture]].map(
                    ([t, v]) => v && (
                      <div key={t}>
                        <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">{t}</h3>
                        <p>{v}</p>
                      </div>
                    )
                  )}
                  {r.recent_news?.length > 0 && (
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Aktuelle News</h3>
                      <ul className="space-y-2">
                        {r.recent_news.map((n, i) => (
                          <li key={i}>
                            <a href={n.url} target="_blank" rel="noreferrer" className="font-medium text-indigo-700 hover:underline">
                              {n.title}
                            </a>{" "}
                            <span className="text-slate-400">{n.date}</span>
                            <div className="text-slate-600">{n.summary}</div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="grid gap-5 md:grid-cols-2">
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Talking Points</h3>
                      <List items={r.talking_points} />
                    </div>
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Fachthemen, die sitzen sollten</h3>
                      <List items={r.case_or_technical_topics} />
                    </div>
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Gute eigene Fragen</h3>
                      <List items={r.smart_questions_to_ask} />
                    </div>
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Typische Fragen</h3>
                      <List items={r.typical_questions} />
                    </div>
                  </div>
                  {r.sources?.length > 0 && (
                    <div>
                      <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">Quellen</h3>
                      <ul className="space-y-1">
                        {r.sources.map((s, i) => (
                          <li key={i}>
                            <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-indigo-700 hover:underline">
                              <ExternalLink size={12} /> {s.title || s.url}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </Card>
            </div>

            <div className="space-y-6">
              <Card title="Deine Interviewer">
                <div className="space-y-4">
                  {plan.interviewers.map((p, i) => (
                    <div key={i} className="flex gap-3">
                      <div className="shrink-0">
                        <Avatar gender={p.gender} size={56} />
                      </div>
                      <div className="text-sm">
                        <div className="font-semibold">{p.name}</div>
                        <div className="text-slate-500">{p.role}</div>
                        <div className="mt-1 text-slate-600">{p.background}</div>
                        <div className="mt-1 text-xs text-slate-400 italic">{p.personality}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
              <Card
                title="Interviewplan"
                action={
                  <button onClick={() => setShowQuestions(!showQuestions)} className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
                    {showQuestions ? <EyeOff size={13} /> : <Eye size={13} />} {showQuestions ? "Fragen verbergen" : "Fragen zeigen (Spoiler)"}
                  </button>
                }
              >
                <ol className="space-y-3">
                  {plan.phases?.map((p, i) => (
                    <li key={i} className="text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-slate-800">
                          {i + 1}. {p.title}
                        </span>
                        <span className="shrink-0 text-xs text-slate-400">{p.minutes} Min</span>
                      </div>
                      <div className="text-slate-500">{p.goal}</div>
                      {showQuestions && p.core_questions?.length > 0 && (
                        <ul className="mt-1 list-disc pl-5 text-xs text-slate-600">
                          {p.core_questions.map((q, k) => (
                            <li key={k}>{q}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
