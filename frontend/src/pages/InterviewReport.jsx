import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, Lightbulb, ListChecks, MessageSquareText, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button, Card, ErrorBox } from "../components/ui.jsx";
import { api } from "../api.js";
import { PageSkeleton } from "@/components/ui/skeleton";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer } from "recharts";

const CRIT = { structure: "Struktur", content: "Inhalt", technical: "Fachwissen", persuasiveness: "Überzeugung", conciseness: "Kürze" };
const avgScore = (s) => { const v = Object.values(s || {}).filter((x) => typeof x === "number"); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

const gradeColor = (g) => (g >= 5 ? "text-ok-text" : g >= 4 ? "text-warn" : "text-err");
const barColor = (v) => (v >= 7 ? "bg-ok" : v >= 5 ? "bg-[#D97706]" : "bg-err");

export default function InterviewReport() {
  const { id } = useParams();
  const [iv, setIv] = useState(null);
  const [error, setError] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);

  useEffect(() => {
    api.get(`/api/interviews/${id}`).then(setIv).catch((e) => setError(e.message));
  }, [id]);

  if (!iv) return <div>{error ? <ErrorBox>{error}</ErrorBox> : <PageSkeleton />}</div>;
  const r = iv.report || {};
  if (!r.overall_grade)
    return (
      <div>
        <ErrorBox>Für dieses Interview gibt es noch keinen Bericht.</ErrorBox>
      </div>
    );

  const next = { ja: ["Nächste Runde: ja", "bg-emerald-100 text-ok-text"], knapp: ["Nächste Runde: knapp", "bg-amber-100 text-warn"], nein: ["Nächste Runde: eher nein", "bg-rose-100 text-err"] }[r.next_round] || ["", ""];
  const names = (iv.plan?.interviewers || []).map((p) => p.name);
  // Kriterien: Bericht, fehlende (z. B. Kürze bei älteren Berichten) aus den Einzelbewertungen
  const evals = iv.evals || [];
  const crit = Object.fromEntries(Object.keys(CRIT).map((k) => {
    if (r.criteria?.[k] != null) return [k, r.criteria[k]];
    const v = evals.map((e) => e.scores?.[k]).filter((x) => typeof x === "number");
    return [k, v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null];
  }).filter(([, v]) => v != null));
  const tmax = Math.max(r.duration_s || 0, ...(iv.transcript || []).map((t) => t.t || 0), 1);
  const timeline = evals.map((e) => ({ t: iv.transcript?.[e.turn]?.t || 0, s: avgScore(e.scores), phase: e.phase, q: e.question }))
    .filter((p) => p.s != null).map((p) => ({ ...p, x: Math.min(98, Math.max(2, (p.t / tmax) * 100)) }));

  return (
    <>
      <header className="mb-6">
        <Link to="/interview" className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
          <ArrowLeft size={14} /> Interview-Simulator
        </Link>
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-[30px] leading-tight font-bold tracking-[-0.02em] text-ink">Interview-Bericht</h1>
            <p className="mt-0.5 text-sm text-muted">
              {iv.job?.company} · {iv.job?.title} · {Math.round((r.duration_s || 0) / 60)} Min
            </p>
          </div>
          <a href={`/api/interviews/${id}/report.pdf`}>
            <Button variant="secondary" icon={Download}>
              PDF-Export
            </Button>
          </a>
          <Link to="/interview">
            <Button icon={RotateCcw}>Neues Interview</Button>
          </Link>
        </div>
      </header>

      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <div className="flex flex-col items-center py-2 text-center">
              <div className="text-xs font-medium tracking-wide text-muted uppercase">Gesamtnote</div>
              <div className={`mt-1 text-6xl font-bold ${gradeColor(r.overall_grade)}`}>{Number(r.overall_grade).toFixed(1)}</div>
              <div className="text-sm text-muted">von 6 (Schweizer Skala)</div>
              {next[0] && <span className={`mt-3 rounded-full px-3 py-1 text-sm font-medium ${next[1]}`}>{next[0]}</span>}
            </div>
          </Card>
          <Card title="Kriterien (Ø aller Antworten)" className="lg:col-span-2">
            <div className="grid items-center gap-4 md:grid-cols-[260px_1fr]">
            <div className="h-[230px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={Object.keys(CRIT).map((k) => ({ k: CRIT[k], v: crit[k] ?? 0 }))} outerRadius="72%">
                  <PolarGrid stroke="var(--color-line)" />
                  <PolarAngleAxis dataKey="k" tick={{ fontSize: 11, fill: "var(--color-muted)" }} />
                  <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
                  <Radar dataKey="v" stroke="#6366F1" fill="#6366F1" fillOpacity={0.25} strokeWidth={2} isAnimationActive />
                </RadarChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-3">
              {Object.entries(crit).map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 text-sm">
                  <span className="w-36 text-ink-2">{CRIT[k] || k}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-chip">
                    <div className={`h-full rounded-full ${barColor(v)}`} style={{ width: `${v * 10}%` }} />
                  </div>
                  <span className="w-12 text-right font-semibold">{v}/10</span>
                </div>
              ))}
            </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-ink-2">{r.summary}</p>
          </Card>
        </div>

        {timeline.length > 0 && (
          <Card title="Zeitachse des Interviews" action={<span className="flex gap-3 text-[11px] text-muted"><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-ok" />stark</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#D97706]" />mittel</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-err" />schwach</span></span>}>
            <div className="relative h-16">
              <div className="absolute inset-x-0 top-7 h-1 rounded-full bg-chip" />
              {timeline.map((p, i) => (
                <div key={i} className="group absolute top-4" style={{ left: `calc(${p.x}% - 9px)` }}>
                  <div className={`h-[18px] w-[18px] rounded-full border-2 border-white shadow ${p.s >= 7 ? "bg-ok" : p.s >= 5 ? "bg-[#D97706]" : "bg-err"}`} />
                  <div className="pointer-events-none absolute bottom-6 left-1/2 z-10 hidden w-64 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-[12px] text-white shadow-lg group-hover:block">
                    <div className="font-semibold">{p.phase} · {p.s.toFixed(1)}/10</div>
                    <div className="mt-0.5 text-white/80">{p.q}</div>
                  </div>
                  <div className="num mt-1 -ml-1 text-[10px] text-muted">{Math.floor(p.t / 60)}:{String(Math.round(p.t % 60)).padStart(2, "0")}</div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Noten pro Phase">
            <div className="divide-y divide-line-soft">
              {(r.phase_grades || []).map((p, i) => (
                <div key={i} className="flex gap-4 py-2.5 text-sm">
                  <div className="flex-1">
                    <div className="font-medium text-ink">{p.phase}</div>
                    <div className="text-muted">{p.comment}</div>
                  </div>
                  <div className={`w-10 shrink-0 text-right text-base font-semibold ${p.grade == null ? "text-slate-300" : gradeColor(p.grade)}`}>
                    {p.grade == null ? "–" : Number(p.grade).toFixed(1)}
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <div className="space-y-6">
            <Card title={<span className="flex items-center gap-2"><ThumbsUp size={15} className="text-ok-text" /> Stärken</span>}>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
                {(r.strengths || []).map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </Card>
            <Card title={<span className="flex items-center gap-2"><ThumbsDown size={15} className="text-rose-500" /> Schwächen</span>}>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-2">
                {(r.weaknesses || []).map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </Card>
          </div>
        </div>

        {r.technical_errors?.length > 0 && (
          <Card title={<span className="flex items-center gap-2"><AlertTriangle size={15} className="text-amber-500" /> Fachliche Fehler</span>}>
            <div className="space-y-4">
              {r.technical_errors.map((e, i) => (
                <div key={i} className="text-sm">
                  <div className="font-medium text-ink">{e.question}</div>
                  <div className="mt-1 grid gap-2 md:grid-cols-2">
                    <div className="rounded-lg bg-err-bg px-3 py-2 text-rose-800"><b>Fehler:</b> {e.issue}</div>
                    <div className="rounded-lg bg-ok-bg px-3 py-2 text-emerald-800"><b>Richtig:</b> {e.correct}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {r.better_answers?.length > 0 && (
          <Card title={<span className="flex items-center gap-2"><Lightbulb size={15} className="text-indigo-500" /> Bessere Formulierungen</span>}>
            <div className="space-y-5">
              {r.better_answers.map((b, i) => (
                <div key={i} className="text-sm">
                  <div className="font-medium text-ink">{b.question}</div>
                  <div className="mt-1.5 grid gap-2 md:grid-cols-2">
                    <div className="rounded-lg border border-line px-3 py-2 text-muted italic">„{b.original}“</div>
                    <div className="rounded-lg border border-accent-line bg-accent-soft/50 px-3 py-2 text-ink">{b.better}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card title={<span className="flex items-center gap-2"><ListChecks size={15} className="text-indigo-500" /> Top-3-Hausaufgaben</span>}>
          <ol className="space-y-2">
            {(r.homework || []).map((h, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">{i + 1}</span>
                <span className="pt-0.5 text-ink-2">{h}</span>
              </li>
            ))}
          </ol>
        </Card>

        <Card
          title={<span className="flex items-center gap-2"><MessageSquareText size={15} /> Gesprächsprotokoll</span>}
          action={
            <button onClick={() => setShowTranscript(!showTranscript)} className="text-xs text-accent hover:underline">
              {showTranscript ? "ausblenden" : "anzeigen"}
            </button>
          }
        >
          {showTranscript ? (
            <div className="space-y-3">
              {iv.transcript.map((t, i) => (
                <div key={i} className={`flex ${t.role === "candidate" ? "justify-end" : ""}`}>
                  <div className={`max-w-[75%] rounded-xl px-4 py-2.5 text-sm ${t.role === "candidate" ? "bg-accent text-white" : "bg-chip text-ink"}`}>
                    <div className={`mb-0.5 text-[11px] ${t.role === "candidate" ? "text-indigo-200" : "text-muted"}`}>
                      {t.role === "candidate" ? "Sie" : names[t.speaker] || "Interviewer"} · Phase {t.phase + 1}
                    </div>
                    {t.text}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted">
              <CheckCircle2 size={15} /> {iv.transcript.length} Beiträge gespeichert (nur lokal).
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
