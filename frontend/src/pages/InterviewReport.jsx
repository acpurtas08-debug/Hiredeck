import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, Lightbulb, ListChecks, MessageSquareText, RotateCcw, ThumbsDown, ThumbsUp } from "lucide-react";
import { Button, Card, ErrorBox } from "../components/ui.jsx";
import { api } from "../api.js";

const CRIT = { structure: "Struktur", content: "Inhalt", technical: "Fachlich", persuasiveness: "Überzeugungskraft" };

const gradeColor = (g) => (g >= 5 ? "text-emerald-600" : g >= 4 ? "text-amber-600" : "text-rose-600");
const barColor = (v) => (v >= 7 ? "bg-emerald-500" : v >= 5 ? "bg-amber-400" : "bg-rose-400");

export default function InterviewReport() {
  const { id } = useParams();
  const [iv, setIv] = useState(null);
  const [error, setError] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);

  useEffect(() => {
    api.get(`/api/interviews/${id}`).then(setIv).catch((e) => setError(e.message));
  }, [id]);

  if (!iv) return <div className="p-8">{error ? <ErrorBox>{error}</ErrorBox> : <p className="text-sm text-slate-500">Lade …</p>}</div>;
  const r = iv.report || {};
  if (!r.overall_grade)
    return (
      <div className="p-8">
        <ErrorBox>Für dieses Interview gibt es noch keinen Bericht.</ErrorBox>
      </div>
    );

  const next = { ja: ["Nächste Runde: ja", "bg-emerald-100 text-emerald-700"], knapp: ["Nächste Runde: knapp", "bg-amber-100 text-amber-700"], nein: ["Nächste Runde: eher nein", "bg-rose-100 text-rose-700"] }[r.next_round] || ["", ""];
  const names = (iv.plan?.interviewers || []).map((p) => p.name);

  return (
    <>
      <header className="border-b border-slate-200 bg-white px-8 py-5">
        <Link to="/interview" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft size={14} /> Interview-Simulator
        </Link>
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold tracking-tight">Interview-Bericht</h1>
            <p className="mt-0.5 text-sm text-slate-500">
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

      <div className="space-y-6 p-8">
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <div className="flex flex-col items-center py-2 text-center">
              <div className="text-xs font-medium tracking-wide text-slate-500 uppercase">Gesamtnote</div>
              <div className={`mt-1 text-6xl font-bold ${gradeColor(r.overall_grade)}`}>{Number(r.overall_grade).toFixed(1)}</div>
              <div className="text-sm text-slate-400">von 6 (Schweizer Skala)</div>
              {next[0] && <span className={`mt-3 rounded-full px-3 py-1 text-sm font-medium ${next[1]}`}>{next[0]}</span>}
            </div>
          </Card>
          <Card title="Kriterien (Ø aller Antworten)" className="lg:col-span-2">
            <div className="space-y-3">
              {Object.entries(r.criteria || {}).map(([k, v]) => (
                <div key={k} className="flex items-center gap-3 text-sm">
                  <span className="w-36 text-slate-600">{CRIT[k] || k}</span>
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${barColor(v)}`} style={{ width: `${v * 10}%` }} />
                  </div>
                  <span className="w-12 text-right font-semibold">{v}/10</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-700">{r.summary}</p>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Noten pro Phase">
            <div className="divide-y divide-slate-100">
              {(r.phase_grades || []).map((p, i) => (
                <div key={i} className="flex gap-4 py-2.5 text-sm">
                  <div className="flex-1">
                    <div className="font-medium text-slate-800">{p.phase}</div>
                    <div className="text-slate-500">{p.comment}</div>
                  </div>
                  <div className={`w-10 shrink-0 text-right text-base font-semibold ${p.grade == null ? "text-slate-300" : gradeColor(p.grade)}`}>
                    {p.grade == null ? "–" : Number(p.grade).toFixed(1)}
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <div className="space-y-6">
            <Card title={<span className="flex items-center gap-2"><ThumbsUp size={15} className="text-emerald-600" /> Stärken</span>}>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                {(r.strengths || []).map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </Card>
            <Card title={<span className="flex items-center gap-2"><ThumbsDown size={15} className="text-rose-500" /> Schwächen</span>}>
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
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
                  <div className="font-medium text-slate-800">{e.question}</div>
                  <div className="mt-1 grid gap-2 md:grid-cols-2">
                    <div className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800"><b>Fehler:</b> {e.issue}</div>
                    <div className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800"><b>Richtig:</b> {e.correct}</div>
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
                  <div className="font-medium text-slate-800">{b.question}</div>
                  <div className="mt-1.5 grid gap-2 md:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 px-3 py-2 text-slate-500 italic">„{b.original}“</div>
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2 text-slate-800">{b.better}</div>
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
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">{i + 1}</span>
                <span className="pt-0.5 text-slate-700">{h}</span>
              </li>
            ))}
          </ol>
        </Card>

        <Card
          title={<span className="flex items-center gap-2"><MessageSquareText size={15} /> Gesprächsprotokoll</span>}
          action={
            <button onClick={() => setShowTranscript(!showTranscript)} className="text-xs text-indigo-600 hover:underline">
              {showTranscript ? "ausblenden" : "anzeigen"}
            </button>
          }
        >
          {showTranscript ? (
            <div className="space-y-3">
              {iv.transcript.map((t, i) => (
                <div key={i} className={`flex ${t.role === "candidate" ? "justify-end" : ""}`}>
                  <div className={`max-w-[75%] rounded-xl px-4 py-2.5 text-sm ${t.role === "candidate" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-800"}`}>
                    <div className={`mb-0.5 text-[11px] ${t.role === "candidate" ? "text-indigo-200" : "text-slate-400"}`}>
                      {t.role === "candidate" ? "Sie" : names[t.speaker] || "Interviewer"} · Phase {t.phase + 1}
                    </div>
                    {t.text}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="flex items-center gap-2 text-sm text-slate-500">
              <CheckCircle2 size={15} /> {iv.transcript.length} Beiträge gespeichert (nur lokal).
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
