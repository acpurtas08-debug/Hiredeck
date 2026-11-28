import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ExternalLink, Pencil, Plus, Radar, RefreshCw, Search, Send, Trash2, X } from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import { Button, Card, ErrorBox, Field, Input, ScoreBadge, Select } from "../components/ui.jsx";
import { api } from "../api.js";

const CONTRACTS = ["", "Praktikum", "Werkstudent", "Vollzeit"];
const SIZES = ["", "Startup", "Mittelstand", "Boutique", "Großunternehmen"];
const PORTAL_LABEL = {
  linkedin: "LinkedIn", indeed: "Indeed", glassdoor: "Glassdoor", jobs_ch: "jobs.ch", jobup: "jobup.ch", stepstone: "StepStone",
  arbeitsagentur: "Arbeitsagentur", efinancialcareers: "eFinancialCareers", karriere_at: "karriere.at", gmail: "Gmail",
};
const PORTAL_CLS = {
  linkedin: "bg-sky-50 text-sky-700",
  indeed: "bg-violet-50 text-violet-700",
  glassdoor: "bg-teal-50 text-teal-700",
  jobs_ch: "bg-rose-50 text-rose-700",
  jobup: "bg-pink-50 text-pink-700",
  stepstone: "bg-blue-50 text-blue-700",
  arbeitsagentur: "bg-red-50 text-red-700",
  efinancialcareers: "bg-amber-50 text-amber-700",
  karriere_at: "bg-emerald-50 text-emerald-700",
  gmail: "bg-slate-100 text-slate-600",
};

const EMPTY = { name: "", keywords: "", field: "", location: "", contract_type: "Praktikum", company_size: "", portals: "" };

function TrackerModal({ initial, sources, onClose, onSaved }) {
  const [t, setT] = useState(() => ({
    ...EMPTY,
    portals: sources.filter((s) => s.default).map((s) => s.id).join(","),
    ...initial,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const portals = t.portals.split(",").filter(Boolean);
  const set = (k) => (e) => setT({ ...t, [k]: e.target.value });

  const save = async () => {
    if (!t.name.trim()) return setError("Bitte einen Namen eingeben.");
    setBusy(true);
    try {
      const res = initial?.id ? await api.put(`/api/trackers/${initial.id}`, t) : await api.post("/api/trackers", t);
      onSaved(res);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="font-semibold">{initial?.id ? "Tracker bearbeiten" : "Neuer Tracker"}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4 px-6 py-5">
          <ErrorBox>{error}</ErrorBox>
          <Field label="Name">
            <Input value={t.name} onChange={set("name")} placeholder="z. B. M&A Praktikum Zürich" autoFocus />
          </Field>
          <Field label="Suchbegriffe (kommagetrennt)">
            <Input value={t.keywords} onChange={set("keywords")} placeholder="M&A Praktikum, Investment Banking Intern" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bereich / Berufsfeld">
              <Input value={t.field} onChange={set("field")} placeholder="M&A / Corporate Finance" />
            </Field>
            <Field label="Standorte (kommagetrennt)">
              <Input value={t.location} onChange={set("location")} placeholder="Zürich, Frankfurt" />
            </Field>
            <Field label="Vertragsart">
              <Select value={t.contract_type} onChange={set("contract_type")}>
                {CONTRACTS.map((c) => (
                  <option key={c} value={c}>
                    {c || "Egal"}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Unternehmensgröße">
              <Select value={t.company_size} onChange={set("company_size")}>
                {SIZES.map((c) => (
                  <option key={c} value={c}>
                    {c || "Egal"}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Portale">
            <div className="flex flex-wrap gap-2">
              {sources.map((s) => {
                const on = portals.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setT({ ...t, portals: (on ? portals.filter((p) => p !== s.id) : [...portals, s.id]).join(",") })}
                    className={`rounded-full border px-3 py-1 text-xs font-medium ${
                      on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 text-slate-600"
                    }`}
                  >
                    {s.label}
                    {s.region && <span className={`ml-1 font-normal ${on ? "text-indigo-200" : "text-slate-400"}`}>{s.region}</span>}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Regionale Portale werden nur für passende Standorte abgefragt (z. B. Arbeitsagentur/StepStone für DE, jobs.ch für CH, karriere.at für AT).
            </p>
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-4">
          <Button variant="secondary" onClick={onClose}>
            Abbrechen
          </Button>
          <Button loading={busy} onClick={save}>
            Speichern
          </Button>
        </div>
      </div>
    </div>
  );
}

function RunPanel({ run }) {
  if (!run || run.state === "idle") return null;
  const pct = run.to_score ? Math.round((run.scored / run.to_score) * 100) : 0;
  const running = run.state === "running";
  return (
    <div className={`rounded-xl border px-5 py-4 text-sm ${running ? "border-indigo-200 bg-indigo-50/60" : "border-slate-200 bg-white"}`}>
      <div className="flex items-center gap-3">
        {running ? (
          <RefreshCw size={16} className="animate-spin text-indigo-600" />
        ) : run.state === "error" ? (
          <AlertTriangle size={16} className="text-rose-500" />
        ) : (
          <CheckCircle2 size={16} className="text-emerald-600" />
        )}
        <span className="font-medium text-slate-700">{run.step}</span>
        <span className="ml-auto text-slate-500">
          {run.found} gefunden · {run.new} neu · {run.scored}/{run.to_score} bewertet
        </span>
      </div>
      {running && run.to_score > 0 && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-indigo-100">
          <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      {run.portals && Object.keys(run.portals).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Object.entries(run.portals).map(([id, p]) => (
            <span
              key={id}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                p.state === "läuft" ? "bg-indigo-100 text-indigo-700" : p.state === "fehler" ? "bg-amber-100 text-amber-800" : p.found ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
              }`}
              title={p.state === "fehler" ? "Portal hat geblockt oder Fehler geliefert" : p.found ? "" : "keine Treffer oder für diesen Standort nicht zuständig"}
            >
              {p.state === "läuft" && <RefreshCw size={10} className="animate-spin" />}
              {p.label} {p.state !== "läuft" && <span className="opacity-70">{p.found}</span>}
            </span>
          ))}
        </div>
      )}
      {run.errors?.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-amber-700">
          {run.errors.map((e, i) => (
            <li key={i} className="flex gap-1.5">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {e}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function JobRadar() {
  const navigate = useNavigate();
  const [trackers, setTrackers] = useState(null); // null = lädt noch
  const [sources, setSources] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [run, setRun] = useState(null);
  const [modal, setModal] = useState(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [portal, setPortal] = useState("");
  const [expanded, setExpanded] = useState(null);

  const loadTrackers = useCallback(async () => {
    const ts = await api.get("/api/trackers");
    setTrackers(ts);
    return ts;
  }, []);

  useEffect(() => {
    Promise.all([loadTrackers(), api.get("/api/sources")])
      .then(([ts, src]) => {
        setSources(src);
        if (ts.length) setActiveId(ts[0].id);
      })
      .catch((e) => setError(e.message));
  }, [loadTrackers]);

  const loadJobs = useCallback(async (id) => {
    if (!id) return setJobs([]);
    setJobs(await api.get(`/api/trackers/${id}/jobs`));
  }, []);

  useEffect(() => {
    if (!activeId) return;
    setExpanded(null);
    loadJobs(activeId).catch((e) => setError(e.message));
    api.get(`/api/trackers/${activeId}/status`).then(setRun);
  }, [activeId, loadJobs]);

  // Fortschritt abfragen, solange ein Lauf aktiv ist
  useEffect(() => {
    if (run?.state !== "running") return;
    const iv = setInterval(async () => {
      const s = await api.get(`/api/trackers/${activeId}/status`);
      setRun(s);
      loadJobs(activeId);
      if (s.state !== "running") loadTrackers();
    }, 2000);
    return () => clearInterval(iv);
  }, [run?.state, activeId, loadJobs, loadTrackers]);

  const active = trackers?.find((t) => t.id === activeId);

  const refresh = async (rescore = false) => {
    setError("");
    try {
      setRun(await api.post(`/api/trackers/${activeId}/run${rescore ? "?rescore=true" : ""}`));
    } catch (e) {
      setError(e.message);
    }
  };

  const remove = async () => {
    if (!confirm(`Tracker „${active.name}“ und seine Stellen löschen?`)) return;
    await api.del(`/api/trackers/${activeId}`);
    const ts = await loadTrackers();
    setActiveId(ts[0]?.id ?? null);
    if (!ts.length) setJobs([]);
  };

  const apply = async (job) => {
    try {
      const a = await api.post("/api/applications", { job_id: job.id });
      setJobs((js) => js.map((j) => (j.id === job.id ? { ...j, application: { id: a.id, status: a.status } } : j)));
    } catch (e) {
      setError(e.message);
    }
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return jobs.filter(
      (j) =>
        (!minScore || (j.match_score ?? -1) >= minScore) &&
        (!portal || j.portal === portal) &&
        (!needle || `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(needle))
    );
  }, [jobs, q, minScore, portal]);

  const portalsInJobs = [...new Set(jobs.map((j) => j.portal))];
  const running = run?.state === "running";

  return (
    <>
      <PageHeader title="Stellen-Radar" subtitle="Alle Portale unter einem Dach – dedupliziert und per KI gegen dein Profil bewertet.">
        <Button icon={Plus} onClick={() => setModal({})}>
          Neuer Tracker
        </Button>
      </PageHeader>

      <div className="space-y-5 p-8">
        <ErrorBox>{error}</ErrorBox>

        {trackers === null ? (
          <p className="text-sm text-slate-500">Lade …</p>
        ) : trackers.length === 0 ? (
          <Card>
            <div className="flex flex-col items-center py-12 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Radar size={22} />
              </div>
              <h3 className="font-semibold">Noch kein Tracker</h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                Ein Tracker ist ein gespeicherter Suchauftrag: Suchbegriffe, Standorte, Vertragsart und Portale.
              </p>
              <Button className="mt-5" icon={Plus} onClick={() => setModal({})}>
                Ersten Tracker anlegen
              </Button>
            </div>
          </Card>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {trackers.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveId(t.id)}
                  className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition ${
                    t.id === activeId ? "border-indigo-600 bg-white text-indigo-700 shadow-sm" : "border-slate-200 bg-white/60 text-slate-600 hover:bg-white"
                  }`}
                >
                  {t.name}
                  <span className={`rounded-full px-2 py-0.5 text-xs ${t.id === activeId ? "bg-indigo-100" : "bg-slate-100"}`}>{t.job_count}</span>
                </button>
              ))}
            </div>

            {active && (
              <Card>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{active.name}</div>
                    <div className="mt-0.5 truncate text-sm text-slate-500">
                      {[active.keywords, active.location, active.contract_type, active.field].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="font-semibold text-emerald-600">{active.top_count} Top-Treffer</div>
                    <div className="text-xs text-slate-400">Score ≥ 70</div>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" icon={Pencil} onClick={() => setModal(active)} title="Bearbeiten" />
                    <Button variant="ghost" icon={Trash2} onClick={remove} title="Löschen" />
                  </div>
                  <Button icon={RefreshCw} loading={running} onClick={() => refresh(false)}>
                    {running ? "Läuft …" : "Jetzt aktualisieren"}
                  </Button>
                </div>
              </Card>
            )}

            <RunPanel run={run} />

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                <Input className="pl-9" placeholder="Firma, Titel oder Ort suchen" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <Select className="w-44" value={minScore} onChange={(e) => setMinScore(Number(e.target.value))}>
                <option value={0}>Alle Scores</option>
                <option value={50}>Score ≥ 50</option>
                <option value={70}>Score ≥ 70</option>
                <option value={85}>Score ≥ 85</option>
              </Select>
              <Select className="w-40" value={portal} onChange={(e) => setPortal(e.target.value)}>
                <option value="">Alle Portale</option>
                {portalsInJobs.map((p) => (
                  <option key={p} value={p}>
                    {PORTAL_LABEL[p] || p}
                  </option>
                ))}
              </Select>
              <span className="text-sm text-slate-500">
                {filtered.length} von {jobs.length} Stellen
              </span>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {filtered.length === 0 ? (
                <div className="p-12 text-center text-sm text-slate-500">
                  {jobs.length ? "Keine Stellen für diese Filter." : "Noch keine Stellen – „Jetzt aktualisieren“ startet die Suche."}
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium tracking-wide text-slate-500 uppercase">
                    <tr>
                      <th className="w-16 px-4 py-3">Score</th>
                      <th className="px-4 py-3">Stelle</th>
                      <th className="px-4 py-3">Ort</th>
                      <th className="px-4 py-3">Portal</th>
                      <th className="px-4 py-3">Datum</th>
                      <th className="w-48 px-4 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((j) => (
                      <FragmentRow
                        key={j.id}
                        job={j}
                        open={expanded === j.id}
                        onToggle={() => setExpanded(expanded === j.id ? null : j.id)}
                        onApply={() => apply(j)}
                        onOpenApp={() => navigate(`/bewerbungen/${j.application.id}`)}
                      />
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>

      {modal && (
        <TrackerModal
          initial={modal}
          sources={sources}
          onClose={() => setModal(null)}
          onSaved={async (t) => {
            setModal(null);
            await loadTrackers();
            setActiveId(t.id);
          }}
        />
      )}
    </>
  );
}

function FragmentRow({ job: j, open, onToggle, onApply, onOpenApp }) {
  return (
    <>
      <tr className="cursor-pointer transition hover:bg-slate-50" onClick={onToggle}>
        <td className="px-4 py-3">
          <ScoreBadge score={j.match_score} />
        </td>
        <td className="px-4 py-3">
          <div className="font-medium text-slate-800">{j.title}</div>
          <div className="text-slate-500">{j.company}</div>
        </td>
        <td className="px-4 py-3 text-slate-600">{j.location}</td>
        <td className="px-4 py-3">
          <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${PORTAL_CLS[j.portal] || "bg-slate-100 text-slate-600"}`}>
            {PORTAL_LABEL[j.portal] || j.portal}
          </span>
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-slate-500">{j.posted_at ? new Date(j.posted_at).toLocaleDateString("de-CH") : "–"}</td>
        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-end gap-1">
            {j.url && (
              <a href={j.url} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Anzeige öffnen">
                <ExternalLink size={16} />
              </a>
            )}
            {j.application ? (
              <button onClick={onOpenApp} className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100">
                {j.application.status}
              </button>
            ) : (
              <Button icon={Send} className="px-3 py-1.5 text-xs" onClick={onApply}>
                Bewerben
              </Button>
            )}
          </div>
        </td>
      </tr>
      {open && (
        <tr className="bg-slate-50/70">
          <td />
          <td colSpan={5} className="px-4 pt-1 pb-4 text-sm text-slate-600">
            <span className="font-medium text-slate-700">Warum dieser Score: </span>
            {j.match_reason || "Noch nicht bewertet."}
          </td>
        </tr>
      )}
    </>
  );
}
