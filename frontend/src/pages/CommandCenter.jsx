import AgentRun from "../components/agent/AgentRun.jsx";
import AgentNetwork from "../components/AgentNetwork.jsx";
import { useFeed } from "../lib/live.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Loader2, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { NumberTicker } from "@/components/magicui/number-ticker";
import { BorderBeam } from "@/components/magicui/border-beam";
import { AgentChip, CompanyLogo, ScoreRing, Sparkline } from "@/components/dashboard";
import { EmptyState } from "@/components/PageHeader";
import { cn, formatDate, formatTime, greeting } from "@/lib/utils";
import { openCommandPalette, scanAll } from "@/lib/actions";
import { api } from "../api.js";

const PORTAL = {
  linkedin: "LinkedIn", indeed: "Indeed", glassdoor: "Glassdoor", jobs_ch: "jobs.ch", jobup: "jobup.ch", stepstone: "StepStone",
  arbeitsagentur: "Arbeitsagentur", efinancialcareers: "eFinancialCareers", karriere_at: "karriere.at", gmail: "Gmail", demo: "Demo",
};

function summaryText(s) {
  if (!s) return "";
  const parts = [];
  if (s.new_top_24h) parts.push(`${s.new_top_24h} neue Top-Treffer`);
  else if (s.new_top_week) parts.push(`${s.new_top_week} neue Top-Treffer diese Woche`);
  if (s.invites) parts.push(`${s.invites} Interview-Einladung${s.invites > 1 ? "en" : ""} erkannt`);
  if (s.waiting_approval) parts.push(`${s.waiting_approval} Bewerbung${s.waiting_approval > 1 ? "en warten" : " wartet"} auf deine Freigabe`);
  return parts.length ? parts.join(" · ") : "Alles erledigt – starte einen Scan für neue Stellen.";
}

function Kpi({ k, i }) {
  // Wert ändert sich live -> kurz aufleuchten
  const prev = useRef(k.value);
  const [flash, setFlash] = useState(0);
  useEffect(() => {
    if (prev.current !== k.value) setFlash((f) => f + 1);
    prev.current = k.value;
  }, [k.value]);
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: i * 0.04 }}>
      <motion.div key={flash} animate={flash ? { scale: [1, 1.035, 1] } : {}} transition={{ duration: 0.5 }}>
      <Card className={cn("rounded-[var(--radius-tile)] px-[18px] py-4 transition-shadow duration-700", flash && "animate-[kpiglow_1.4s_ease-out]")}>
        <div className="text-xs font-medium text-muted">{k.label}</div>
        <div className="mt-2 flex items-end justify-between gap-2">
          <NumberTicker value={k.value} className="text-[30px] leading-none font-semibold tracking-[-0.03em] text-ink" />
          <Sparkline data={k.spark} />
        </div>
        <div className="mt-1.5 truncate text-xs font-medium text-ok-text">{k.delta}</div>
      </Card>
      </motion.div>
    </motion.div>
  );
}

function JobRow({ j, i, onApply, busy }) {
  const navigate = useNavigate();
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25, delay: 0.1 + i * 0.05 }}
      className="flex items-center gap-3.5 border-t border-line-soft py-[13px]"
    >
      <CompanyLogo company={j.company} domain={j.domain} />
      <div className="min-w-0 flex-1">
        <a href={j.url || undefined} target="_blank" rel="noreferrer" className="block truncate text-sm font-semibold text-ink hover:text-accent" title={j.title}>
          {j.title}
        </a>
        <div className="mt-0.5 truncate text-[13px] text-muted">
          {j.company} · {j.city || "–"} · <span className="num text-xs">{j.posted_at ? formatDate(j.posted_at) : "–"}</span>
        </div>
      </div>
      <Badge className="hidden xl:inline-flex">{PORTAL[j.portal] || j.portal}</Badge>
      <ScoreRing score={j.score} />
      {j.application ? (
        <Button variant="secondary" size="sm" className="w-[104px]" onClick={() => navigate(`/bewerbungen/${j.application.id}`)}>
          {j.application.status}
        </Button>
      ) : (
        <Button variant="soft" size="sm" className="w-[104px]" disabled={busy} onClick={() => onApply(j)}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : "Bewerben"}
        </Button>
      )}
    </motion.div>
  );
}

function ActivityFeed({ onNew }) {
  const navigate = useNavigate();
  const [events, setEvents] = useState(null);
  const [fresh, setFresh] = useState(new Set());

  useEffect(() => {
    api.get(`/api/events?limit=7`).then(setEvents).catch(() => setEvents([]));
  }, []);

  // neue Einträge kommen per Server-Sent Events (kein Polling mehr)
  const onItem = useCallback((item) => {
    setEvents((list) => (list && !list.some((e) => e.id === item.id) ? [item, ...list].slice(0, 7) : list));
    setFresh((f) => new Set(f).add(item.id));
    setTimeout(() => setFresh((f) => { const n = new Set(f); n.delete(item.id); return n; }), 2200);
    onNew?.();
  }, [onNew]);
  useFeed(onItem);

  const today = new Date().toDateString();
  return (
    <Card className="min-w-0 flex-[2_1_340px] px-[22px] py-5">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-base font-bold text-ink">Agenten-Aktivität</h2>
        <span className="flex items-center gap-1.5 text-xs font-semibold text-ok-text">
          <span className="relative flex h-[7px] w-[7px]">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-50" />
            <span className="relative inline-flex h-[7px] w-[7px] rounded-full bg-ok" />
          </span>
          Live
        </span>
      </div>
      {events === null ? (
        <div className="space-y-3 pt-2">
          {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}
        </div>
      ) : events.length === 0 ? (
        <p className="border-t border-line-soft py-6 text-center text-sm text-muted">Noch keine Aktivität. Starte einen Scan.</p>
      ) : (
        <ul>
          <AnimatePresence initial={false}>
            {events.map((e) => {
              const d = new Date(e.created_at);
              return (
                <motion.li
                  key={e.id}
                  layout
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  onClick={() => e.link && navigate(e.link)}
                  className={cn("flex gap-3 border-t border-line-soft py-2.5 transition-colors duration-1000", e.link && "cursor-pointer hover:bg-page/70", fresh.has(e.id) && "bg-accent-soft/80")}
                >
                  <div className="num w-10 shrink-0 pt-0.5 text-xs text-muted">{d.toDateString() === today ? formatTime(e.created_at) : formatDate(e.created_at)}</div>
                  <div className="min-w-0">
                    <AgentChip agent={e.agent} />
                    <div className="mt-[5px] text-[13px] leading-snug text-[#2A3042]">{e.text}</div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </Card>
  );
}

const STAGE_STYLE = {
  Freigegeben: "bg-accent-soft text-accent-hover",
  Interview: "bg-warn-bg text-warn",
};

export default function CommandCenter() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [name, setName] = useState("");
  const [scan, setScan] = useState(false);
  const [applying, setApplying] = useState(null);
  const [error, setError] = useState("");

  const [scanRuns, setScanRuns] = useState([]);
  const refreshTimer = useRef(null);
  const load = useCallback(() => api.get("/api/dashboard").then(setData).catch((e) => setError(e.message)), []);

  // neue Agenten-Ereignisse -> KPIs kurz danach neu laden (gebündelt)
  const refreshSoon = useCallback(() => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(load, 1500);
  }, [load]);

  useEffect(() => {
    load();
    api.get("/api/profile").then((p) => setName(p?.data?.personal?.first_name || "")).catch(() => {});
  }, [load]);

  // Während eines Scans den Fortschritt der Tracker abfragen
  useEffect(() => {
    if (!scan) return;
    const t = setInterval(async () => {
      const ts = await api.get("/api/trackers").catch(() => []);
      if (ts.every((tr) => tr.run?.state !== "running")) {
        setScan(false);
        load();
      }
    }, 3000);
    return () => clearInterval(t);
  }, [scan, load]);

  const startScan = async () => {
    setError("");
    try {
      const n = await scanAll();
      if (!n) return navigate("/stellen?neu=1");
      setScanRuns(scanAll.lastRuns || []);
      setScan(true);
    } catch (e) {
      setError(e.message);
    }
  };

  const apply = async (j) => {
    setApplying(j.id);
    try {
      const a = await api.post("/api/applications", { job_id: j.id });
      navigate(`/bewerbungen/${a.id}`);
    } catch (e) {
      setError(e.message);
      setApplying(null);
    }
  };

  const now = new Date();
  const dateLabel = now.toLocaleDateString("de-CH", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="flex flex-col gap-[22px]">
      {/* Kopf */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="label-caps">{dateLabel}</div>
          <h1 className="mt-1.5 mb-1 text-[30px] leading-tight font-bold tracking-[-0.02em] text-ink">
            {greeting(now)}
            {name ? `, ${name}` : ""}
          </h1>
          {data ? <div className="text-sm text-muted">{summaryText(data.summary)}</div> : <Skeleton className="mt-1 h-4 w-96" />}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="secondary" className="font-normal text-muted" onClick={openCommandPalette}>
            Suchen …<span className="num ml-[18px] text-ink-2">Ctrl K</span>
          </Button>
          <Button className="overflow-hidden px-[18px]" onClick={startScan} disabled={scan}>
            <Radar size={16} className={scan ? "animate-pulse" : ""} />
            {scan ? "Scan läuft …" : "Jetzt scannen"}
            {!scan && <BorderBeam size={36} duration={5} />}
          </Button>
        </div>
      </div>

      {error && <div className="rounded-[10px] border border-[#F5C2BE] bg-err-bg px-4 py-3 text-sm text-err">{error}</div>}

      {scanRuns.length > 0 && (
        <div className="grid gap-2.5 md:grid-cols-2">
          {scanRuns.map((rid) => (
            <AgentRun key={rid} runId={rid} size="compact" title="Stellen-Scan" />
          ))}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-5 gap-3.5">
        {data
          ? data.kpis.map((k, i) => <Kpi key={k.key} k={k} i={i} />)
          : [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[112px] rounded-[var(--radius-tile)]" />)}
      </div>

      {/* Top-Chancen + Agenten-Aktivität */}
      <div className="flex flex-wrap items-start gap-[18px]">
        <Card className="min-w-0 flex-[3_1_520px] px-[22px] py-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Top-Chancen</h2>
            {data?.total_jobs > 0 && (
              <Link to="/stellen" className="inline-flex items-center gap-1 text-[13px] font-semibold text-accent hover:text-accent-hover">
                Alle <span className="num">{data.total_jobs}</span> Stellen <ArrowRight size={14} />
              </Link>
            )}
          </div>
          {!data ? (
            <div className="space-y-3 pt-2">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[56px]" />)}
            </div>
          ) : data.top_jobs.length === 0 ? (
            <EmptyState icon={Radar} title="Noch keine Stellen" text="Lege einen Tracker an, dann sucht der Radar auf allen Portalen." action="Tracker anlegen" onAction={() => navigate("/stellen?neu=1")} />
          ) : (
            data.top_jobs.map((j, i) => <JobRow key={j.id} j={j} i={i} onApply={apply} busy={applying === j.id} />)
          )}
        </Card>
        <ActivityFeed onNew={refreshSoon} />
      </div>

      <AgentNetwork />

      {/* Pipeline */}
      <Card className="px-[22px] py-5">
        <h2 className="mb-3.5 text-base font-bold text-ink">Pipeline</h2>
        <div className="grid grid-cols-6 gap-2.5">
          {(data?.pipeline || Array.from({ length: 6 }, (_, i) => ({ label: i }))).map((s, i) =>
            data ? (
              <button
                key={s.label}
                onClick={() => navigate(s.label === "Entdeckt" ? "/stellen" : "/bewerbungen")}
                className={cn("rounded-xl px-3.5 py-3 text-left transition hover:ring-1 hover:ring-line", STAGE_STYLE[s.label] || "bg-tile text-ink")}
              >
                <div className="text-xs font-medium text-ink-2">{s.label}</div>
                <NumberTicker value={s.count} delay={0.1 + i * 0.03} className="mt-1 text-2xl font-semibold" />
              </button>
            ) : (
              <Skeleton key={i} className="h-[72px] rounded-xl" />
            )
          )}
        </div>
      </Card>
    </div>
  );
}
