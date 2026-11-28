import AgentRun from "../components/agent/AgentRun.jsx";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle, Check, CheckCircle2, ExternalLink, GraduationCap, LayoutGrid, Loader2, Map as MapIcon, Pencil, Plus, Radar, RefreshCw, Rows3, Search, Send, Trash2, X,
} from "lucide-react";
import PageHeader, { EmptyState } from "../components/PageHeader.jsx";
import { Button, ErrorBox, Field, Input, Select } from "../components/ui.jsx";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageSkeleton, Skeleton } from "@/components/ui/skeleton";
import { CompanyLogo, ScoreRing, scoreTone } from "@/components/dashboard";
import { cn, formatDate } from "@/lib/utils";
import { api } from "../api.js";

const RadarMap = lazy(() => import("../components/RadarMap.jsx"));

const CONTRACTS = ["", "Praktikum", "Werkstudent", "Vollzeit"];
const SIZES = ["", "Startup", "Mittelstand", "Boutique", "Großunternehmen"];
export const PORTAL_LABEL = {
  linkedin: "LinkedIn", indeed: "Indeed", glassdoor: "Glassdoor", jobs_ch: "jobs.ch", jobup: "jobup.ch", stepstone: "StepStone",
  arbeitsagentur: "Arbeitsagentur", efinancialcareers: "eFinancialCareers", karriere_at: "karriere.at", gmail: "Gmail", demo: "Demo",
};
const PARTS = [
  ["skills", "Skills"], ["branche", "Branche"], ["standort", "Standort"], ["timing", "Timing"], ["senioritaet", "Seniorität"],
];
const BAR = { ok: "bg-ok", warn: "bg-[#D97706]", err: "bg-err" };
const EMPTY = { name: "", keywords: "", field: "", location: "", contract_type: "Praktikum", company_size: "", portals: "" };
const DAY = 86400000;

// ------------------------------------------------------------------ Tracker-Dialog
function TrackerModal({ initial, sources, onClose, onSaved }) {
  const [t, setT] = useState(() => ({ ...EMPTY, portals: sources.filter((s) => s.default).map((s) => s.id).join(","), ...initial }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const portals = t.portals.split(",").filter(Boolean);
  const set = (k) => (e) => setT({ ...t, [k]: e.target.value });

  const save = async () => {
    if (!t.name.trim()) return setError("Bitte einen Namen eingeben.");
    setBusy(true);
    try {
      onSaved(initial?.id ? await api.put(`/api/trackers/${initial.id}`, t) : await api.post("/api/trackers", t));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1222]/30 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-lg rounded-[16px] border border-line bg-card shadow-[0_24px_48px_-12px_rgba(16,24,40,0.25)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line-soft px-6 py-4">
          <h2 className="text-base font-bold">{initial?.id ? "Tracker bearbeiten" : "Neuer Tracker"}</h2>
          <button onClick={onClose} className="text-muted hover:text-ink" aria-label="Schliessen">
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
                {CONTRACTS.map((c) => <option key={c} value={c}>{c || "Egal"}</option>)}
              </Select>
            </Field>
            <Field label="Unternehmensgröße">
              <Select value={t.company_size} onChange={set("company_size")}>
                {SIZES.map((c) => <option key={c} value={c}>{c || "Egal"}</option>)}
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
                    className={cn("rounded-full border px-3 py-1 text-xs font-semibold", on ? "border-accent bg-accent text-white" : "border-line text-ink-2")}
                  >
                    {s.label}
                    {s.region && <span className={cn("ml-1 font-normal", on ? "text-white/80" : "text-muted")}>{s.region}</span>}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-muted">Regionale Portale werden nur für passende Standorte abgefragt (z. B. Arbeitsagentur/StepStone für DE, jobs.ch für CH, karriere.at für AT).</p>
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-line-soft px-6 py-4">
          <Button variant="secondary" onClick={onClose}>Abbrechen</Button>
          <Button loading={busy} onClick={save}>Speichern</Button>
        </div>
      </motion.div>
    </div>
  );
}

// ------------------------------------------------------------------ Fortschritt pro Portal
function RunPanel({ run }) {
  if (!run || run.state === "idle") return null;
  if (run.run_id) {
    // Live-Schritte (Portale, Dubletten, Matcher) kommen per SSE
    return (
      <div className="space-y-2">
        <AgentRun runId={run.run_id} size="compact" title="Stellen-Scan" />
        {run.errors?.length > 0 && (
          <details className="px-1 text-xs text-warn">
            <summary className="cursor-pointer">{run.errors.length} Hinweis(e) von Portalen</summary>
            <ul className="mt-1 space-y-0.5">{run.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </details>
        )}
      </div>
    );
  }
  const running = run.state === "running";
  const pct = run.to_score ? Math.round((run.scored / run.to_score) * 100) : 0;
  return (
    <Card className={cn("px-5 py-4 text-sm", running && "border-accent-line bg-accent-soft")}>
      <div className="flex items-center gap-3">
        {running ? <RefreshCw size={16} className="animate-spin text-accent" /> : run.state === "error" ? <AlertTriangle size={16} className="text-err" /> : <CheckCircle2 size={16} className="text-ok-text" />}
        <span className="font-semibold text-ink">{run.step}</span>
        <span className="ml-auto text-muted">
          <span className="num">{run.found}</span> gefunden · <span className="num">{run.new}</span> neu · <span className="num">{run.scored}/{run.to_score}</span> bewertet
        </span>
      </div>
      {run.portals && Object.keys(run.portals).length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
          {Object.entries(run.portals).map(([id, p], i) => (
            <span key={id} className="inline-flex items-center gap-1">
              {i > 0 && <span className="mr-2 text-line">·</span>}
              <span className={cn("font-semibold", p.state === "fehler" ? "text-warn" : p.found ? "text-ink" : "text-muted")}>{p.label}</span>
              {p.state === "läuft" ? (
                <Loader2 size={12} className="animate-spin text-accent" />
              ) : p.state === "fehler" ? (
                <AlertTriangle size={12} className="text-warn" />
              ) : (
                <Check size={13} className={p.found ? "text-ok" : "text-muted"} />
              )}
              {p.state !== "läuft" && <span className="num text-xs text-muted">{p.found}</span>}
            </span>
          ))}
        </div>
      )}
      {running && run.to_score > 0 && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      {run.errors?.length > 0 && (
        <details className="mt-2 text-xs text-warn">
          <summary className="cursor-pointer">{run.errors.length} Hinweis(e) von Portalen</summary>
          <ul className="mt-1 space-y-0.5">{run.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
        </details>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ Stellen-Karte
function PartBars({ parts }) {
  if (!parts || !Object.keys(parts).length) return <p className="text-xs text-muted">Teil-Scores folgen beim nächsten Aktualisieren.</p>;
  return (
    <div className="grid grid-cols-5 gap-2.5">
      {PARTS.map(([k, label]) => {
        const v = parts[k] ?? 0;
        return (
          <div key={k}>
            <div className="flex items-baseline justify-between text-[11px] font-medium text-muted">
              <span>{label}</span>
              <span className="num">{v}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line-soft">
              <div className={cn("h-full rounded-full", BAR[scoreTone(v)])} style={{ width: `${v}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function JobCard({ j, fresh, onApply, onOpenApp }) {
  return (
    <motion.div
      layout
      initial={fresh ? { boxShadow: "0 0 0 3px rgba(79,70,229,.45)" } : false}
      animate={{ boxShadow: "0 0 0 0px rgba(79,70,229,0)" }}
      transition={{ duration: fresh ? 2.5 : 0 }}
      className="group rounded-[16px]"
    >
      <Card className="flex h-full flex-col px-[18px] py-4 transition-shadow group-hover:shadow-[0_8px_24px_-12px_rgba(16,24,40,0.18)]">
        <div className="flex items-start gap-3.5">
          <CompanyLogo company={j.company} domain={j.domain} />
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-sm font-semibold text-ink" title={j.title}>{j.title}</div>
            <div className="mt-0.5 truncate text-[13px] text-muted">{j.company} · {(j.location || "–").split(",")[0]}</div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge>{PORTAL_LABEL[j.portal] || j.portal}</Badge>
              <span className="num text-xs text-muted">{j.posted_at ? formatDate(j.posted_at, { day: "2-digit", month: "2-digit", year: "2-digit" }) : "–"}</span>
              {fresh && <Badge tone="accent">neu</Badge>}
            </div>
          </div>
          <ScoreRing score={j.match_score} />
        </div>
        {/* Begründung + Teil-Scores klappen beim Überfahren auf */}
        <div className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-300 group-hover:grid-rows-[1fr] group-focus-within:grid-rows-[1fr]">
          <div className="overflow-hidden">
            <div className="mt-3 border-t border-line-soft pt-3">
              <p className="mb-3 text-[13px] leading-snug text-ink-2">{j.match_reason || "Noch nicht bewertet."}</p>
              <PartBars parts={j.parts} />
            </div>
          </div>
        </div>
        <div className="mt-auto flex items-center justify-end gap-2 pt-3">
          {j.url && (
            <a href={j.url} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[13px] font-semibold text-muted hover:bg-chip hover:text-ink">
              <ExternalLink size={14} /> Anzeige
            </a>
          )}
          <Link to={`/vorbereitung?job=${j.id}`} title="Interview vorbereiten"><Button variant="ghost" icon={GraduationCap} className="h-8 text-[13px]">Vorbereiten</Button></Link>
          {j.application ? (
            <Button variant="secondary" className="h-8 text-[13px]" onClick={onOpenApp}>{j.application.status}</Button>
          ) : (
            <Button variant="soft" icon={Send} className="h-8 text-[13px]" onClick={onApply}>Bewerben</Button>
          )}
        </div>
      </Card>
    </motion.div>
  );
}

// ------------------------------------------------------------------ Tabellenzeile
function TableRow({ j, fresh, open, onToggle, onApply, onOpenApp }) {
  return (
    <>
      <tr className={cn("cursor-pointer transition hover:bg-page", fresh && "bg-accent-soft")} onClick={onToggle}>
        <td className="px-4 py-3"><ScoreRing score={j.match_score} size={40} /></td>
        <td className="px-4 py-3">
          <div className="font-semibold text-ink">{j.title}</div>
          <div className="text-muted">{j.company}</div>
        </td>
        <td className="px-4 py-3 text-ink-2">{(j.location || "–").split(",")[0]}</td>
        <td className="px-4 py-3"><Badge>{PORTAL_LABEL[j.portal] || j.portal}</Badge></td>
        <td className="num px-4 py-3 text-[13px] whitespace-nowrap text-muted">{j.posted_at ? formatDate(j.posted_at, { day: "2-digit", month: "2-digit", year: "numeric" }) : "–"}</td>
        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-end gap-1">
            {j.url && (
              <a href={j.url} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-muted hover:bg-chip hover:text-ink" title="Anzeige öffnen">
                <ExternalLink size={16} />
              </a>
            )}
            <Link to={`/vorbereitung?job=${j.id}`} title="Interview vorbereiten"><Button variant="ghost" icon={GraduationCap} className="h-8 text-[13px]" /></Link>
            {j.application ? (
              <Button variant="secondary" className="h-8 text-[13px]" onClick={onOpenApp}>{j.application.status}</Button>
            ) : (
              <Button variant="soft" icon={Send} className="h-8 text-[13px]" onClick={onApply}>Bewerben</Button>
            )}
          </div>
        </td>
      </tr>
      {open && (
        <tr className="bg-page">
          <td />
          <td colSpan={5} className="px-4 pt-1 pb-4">
            <p className="mb-3 text-[13px] text-ink-2"><span className="font-semibold text-ink">Warum dieser Score: </span>{j.match_reason || "Noch nicht bewertet."}</p>
            <div className="max-w-2xl"><PartBars parts={j.parts} /></div>
          </td>
        </tr>
      )}
    </>
  );
}

// ------------------------------------------------------------------ Seite
export default function JobRadar() {
  const navigate = useNavigate();
  const [trackers, setTrackers] = useState(null); // null = lädt noch
  const [sources, setSources] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [jobs, setJobs] = useState(null);
  const [run, setRun] = useState(null);
  const [modal, setModal] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState(() => localStorage.getItem("radar-view") || "cards");
  const [expanded, setExpanded] = useState(null);
  const [fresh, setFresh] = useState(new Set());
  const knownIds = useRef(null);
  const [params, setParams] = useSearchParams();
  // Filter
  const [q, setQ] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [portals, setPortals] = useState([]);
  const [city, setCity] = useState("");
  const [days, setDays] = useState(0);
  const [onlyNew, setOnlyNew] = useState(false);

  useEffect(() => localStorage.setItem("radar-view", view), [view]);

  // Command-Palette "Neuen Tracker anlegen" -> /stellen?neu=1 öffnet den Dialog
  useEffect(() => {
    if (params.get("neu")) {
      setModal({});
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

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
    const list = await api.get(`/api/trackers/${id}/jobs`);
    // neue Stellen seit dem letzten Laden kurz hervorheben
    if (knownIds.current) {
      const added = list.filter((j) => !knownIds.current.has(j.id)).map((j) => j.id);
      if (added.length) {
        setFresh((f) => new Set([...f, ...added]));
        setTimeout(() => setFresh((f) => new Set([...f].filter((x) => !added.includes(x)))), 8000);
      }
    }
    knownIds.current = new Set(list.map((j) => j.id));
    setJobs(list);
  }, []);

  useEffect(() => {
    if (!activeId) return;
    knownIds.current = null;
    setJobs(null);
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
  const running = run?.state === "running";

  const refresh = async () => {
    setError("");
    try {
      setRun(await api.post(`/api/trackers/${activeId}/run`));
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

  const all = jobs || [];
  const portalsInJobs = [...new Set(all.map((j) => j.portal))];
  const cities = [...new Set(all.map((j) => (j.location || "").split(",")[0].trim()).filter(Boolean))].sort();
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const now = Date.now();
    return all.filter((j) => {
      const created = j.created_at ? new Date(j.created_at).getTime() : 0;
      const posted = j.posted_at ? new Date(j.posted_at).getTime() : created;
      return (
        (!minScore || (j.match_score ?? -1) >= minScore) &&
        (!portals.length || portals.includes(j.portal)) &&
        (!city || (j.location || "").split(",")[0].trim() === city) &&
        (!days || now - posted <= days * DAY) &&
        (!onlyNew || now - created <= DAY || fresh.has(j.id)) &&
        (!needle || `${j.title} ${j.company} ${j.location}`.toLowerCase().includes(needle))
      );
    });
  }, [all, q, minScore, portals, city, days, onlyNew, fresh]);

  const resetFilters = () => {
    setQ(""); setMinScore(0); setPortals([]); setCity(""); setDays(0); setOnlyNew(false);
  };
  const filtersActive = q || minScore || portals.length || city || days || onlyNew;

  return (
    <>
      <PageHeader title="Stellen-Radar" subtitle="Alle Portale unter einem Dach – dedupliziert und per KI gegen dein Profil bewertet.">
        <Button icon={Plus} onClick={() => setModal({})}>Neuer Tracker</Button>
      </PageHeader>

      <div className="space-y-5">
        <ErrorBox>{error}</ErrorBox>

        {trackers === null ? (
          <PageSkeleton />
        ) : trackers.length === 0 ? (
          <EmptyState icon={Radar} title="Noch kein Tracker" text="Ein Tracker ist ein gespeicherter Suchauftrag: Suchbegriffe, Standorte, Vertragsart und Portale." action="Ersten Tracker anlegen" onAction={() => setModal({})} />
        ) : (
          <>
            {/* Tracker-Tabs */}
            <div className="flex flex-wrap items-center gap-2">
              {trackers.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveId(t.id)}
                  className={cn(
                    "flex h-10 items-center gap-2 rounded-[10px] border px-4 text-sm font-semibold transition",
                    t.id === activeId ? "border-accent-line bg-accent-soft text-accent-hover" : "border-line bg-white text-ink-2 hover:border-accent-line"
                  )}
                >
                  {t.name}
                  <span className={cn("num rounded-md px-1.5 py-0.5 text-xs", t.id === activeId ? "bg-white text-accent-hover" : "bg-chip text-muted")}>{t.job_count}</span>
                </button>
              ))}
            </div>

            {active && (
              <Card className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-ink">{active.name}</div>
                  <div className="mt-0.5 truncate text-sm text-muted">{[active.keywords, active.location, active.contract_type, active.field].filter(Boolean).join(" · ")}</div>
                </div>
                <div className="text-right text-sm">
                  <div className="font-semibold text-ok-text"><span className="num">{active.top_count}</span> Top-Treffer</div>
                  <div className="text-xs text-muted">Score ≥ 70</div>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" icon={Pencil} onClick={() => setModal(active)} title="Tracker bearbeiten" />
                  <Button variant="ghost" icon={Trash2} onClick={remove} title="Tracker löschen" />
                </div>
                <Button icon={RefreshCw} loading={running} onClick={refresh}>{running ? "Läuft …" : "Jetzt aktualisieren"}</Button>
              </Card>
            )}

            <RunPanel run={run} />

            {/* Filterleiste + Ansicht */}
            <Card className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
              <div className="relative min-w-[200px] flex-1">
                <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
                <Input className="pl-9" placeholder="Firma, Titel oder Ort" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <label className="flex items-center gap-2.5 text-[13px] text-ink-2">
                <span className="label-caps">Score ≥</span>
                <input type="range" min={0} max={95} step={5} value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} className="w-28 accent-[#4F46E5]" aria-label="Mindest-Score" />
                <span className="num w-7 text-right font-semibold text-ink">{minScore}</span>
              </label>
              <Select className="w-40" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Ort">
                <option value="">Alle Orte</option>
                {cities.map((c) => <option key={c}>{c}</option>)}
              </Select>
              <Select className="w-36" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Datum">
                <option value={0}>Jedes Datum</option>
                <option value={7}>Letzte 7 Tage</option>
                <option value={14}>Letzte 14 Tage</option>
                <option value={30}>Letzte 30 Tage</option>
              </Select>
              <button
                onClick={() => setOnlyNew(!onlyNew)}
                className={cn("h-10 rounded-[10px] border px-3 text-[13px] font-semibold", onlyNew ? "border-accent-line bg-accent-soft text-accent-hover" : "border-line text-ink-2")}
              >
                Nur neue
              </button>
              <div className="ml-auto flex rounded-[10px] border border-line bg-page p-0.5">
                {[["cards", "Karten", LayoutGrid], ["table", "Tabelle", Rows3], ["map", "Karte", MapIcon]].map(([v, label, Icon]) => (
                  <button
                    key={v}
                    onClick={() => setView(v)}
                    className={cn("flex h-8 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-semibold", view === v ? "bg-white text-ink shadow-[var(--shadow-card)]" : "text-muted hover:text-ink")}
                  >
                    <Icon size={14} /> {label}
                  </button>
                ))}
              </div>
              <div className="flex w-full flex-wrap items-center gap-1.5">
                <span className="label-caps mr-1">Portale</span>
                {portalsInJobs.map((p) => {
                  const on = portals.includes(p);
                  return (
                    <button
                      key={p}
                      onClick={() => setPortals(on ? portals.filter((x) => x !== p) : [...portals, p])}
                      className={cn("rounded-full border px-2.5 py-0.5 text-xs font-semibold", on ? "border-accent bg-accent text-white" : "border-line text-ink-2 hover:border-accent-line")}
                    >
                      {PORTAL_LABEL[p] || p}
                    </button>
                  );
                })}
                <span className="ml-auto text-[13px] text-muted">
                  <span className="num">{filtered.length}</span> von <span className="num">{all.length}</span> Stellen
                  {filtersActive ? <button onClick={resetFilters} className="ml-3 font-semibold text-accent hover:text-accent-hover">Filter zurücksetzen</button> : null}
                </span>
              </div>
            </Card>

            {/* Ergebnisse */}
            {jobs === null ? (
              <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[150px] rounded-[16px]" />)}</div>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={Search}
                title={all.length ? "Keine Stellen für diese Filter" : "Noch keine Stellen"}
                text={all.length ? "Lockere die Filter, um mehr Stellen zu sehen." : "„Jetzt aktualisieren“ startet die Suche auf allen Portalen."}
                action={all.length ? "Filter zurücksetzen" : "Jetzt aktualisieren"}
                onAction={all.length ? resetFilters : refresh}
              />
            ) : view === "cards" ? (
              <div className="grid items-start gap-4 md:grid-cols-2">
                <AnimatePresence initial={false}>
                  {filtered.slice(0, 120).map((j) => (
                    <JobCard key={j.id} j={j} fresh={fresh.has(j.id)} onApply={() => apply(j)} onOpenApp={() => navigate(`/bewerbungen/${j.application.id}`)} />
                  ))}
                </AnimatePresence>
                {filtered.length > 120 && <p className="text-sm text-muted md:col-span-2">Die ersten 120 Stellen werden angezeigt – Filter grenzen weiter ein.</p>}
              </div>
            ) : view === "table" ? (
              <Card className="overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="border-b border-line bg-page text-left">
                    <tr className="[&>th]:label-caps [&>th]:px-4 [&>th]:py-3">
                      <th className="w-16">Score</th><th>Stelle</th><th>Ort</th><th>Portal</th><th>Datum</th><th className="w-48" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft">
                    {filtered.map((j) => (
                      <TableRow
                        key={j.id}
                        j={j}
                        fresh={fresh.has(j.id)}
                        open={expanded === j.id}
                        onToggle={() => setExpanded(expanded === j.id ? null : j.id)}
                        onApply={() => apply(j)}
                        onOpenApp={() => navigate(`/bewerbungen/${j.application.id}`)}
                      />
                    ))}
                  </tbody>
                </table>
              </Card>
            ) : (
              <Suspense fallback={<Skeleton className="h-[560px] rounded-[16px]" />}>
                <RadarMap jobs={filtered} onApply={apply} onOpenApp={(j) => navigate(`/bewerbungen/${j.application.id}`)} />
              </Suspense>
            )}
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
