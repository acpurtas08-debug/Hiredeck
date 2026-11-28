import AgentRun from "../components/agent/AgentRun.jsx";
import { newRunId } from "../lib/runs.js";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Briefcase, ChevronDown, EyeOff, FileUp, GraduationCap, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import PageHeader, { EmptyState } from "../components/PageHeader.jsx";
import { Card as UICard } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Button, Card, ErrorBox, Field, Input, TagInput, TextArea, ToggleChips } from "../components/ui.jsx";
import { api } from "../api.js";
import { PageSkeleton } from "@/components/ui/skeleton";

const REGIONS = ["Deutschland", "Schweiz", "Österreich", "DACH", "Europa"];
const SIZES = ["Startup", "Mittelstand", "Boutique", "Großunternehmen", "Bulge Bracket"];
const CONTRACTS = ["Praktikum", "Werkstudent", "Vollzeit"];

const PERSONAL = [
  ["first_name", "Vorname"],
  ["last_name", "Nachname"],
  ["email", "E-Mail"],
  ["phone", "Telefon"],
  ["address", "Adresse"],
  ["city", "Stadt"],
  ["country", "Land"],
  ["linkedin", "LinkedIn"],
];

const lines = (arr) => (arr || []).join("\n");
const fromLines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);

function Station({ item, kind, onChange, onRemove }) {
  const set = (k) => (e) => onChange({ ...item, [k]: e.target.value });
  const isExp = kind === "experience";
  const listKey = isExp ? "achievements" : "details";
  return (
    <div className="rounded-lg border border-line p-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label={isExp ? "Rolle" : "Abschluss"}>
          <Input value={(isExp ? item.role : item.degree) || ""} onChange={set(isExp ? "role" : "degree")} />
        </Field>
        <Field label={isExp ? "Unternehmen" : "Institution"}>
          <Input value={(isExp ? item.company : item.institution) || ""} onChange={set(isExp ? "company" : "institution")} />
        </Field>
        <Field label="Ort">
          <Input value={item.location || ""} onChange={set("location")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Von">
            <Input value={item.start || ""} onChange={set("start")} />
          </Field>
          <Field label="Bis">
            <Input value={item.end || ""} onChange={set("end")} />
          </Field>
        </div>
      </div>
      {isExp && (
        <div className="mt-3">
          <Field label="Beschreibung">
            <Input value={item.description || ""} onChange={set("description")} />
          </Field>
        </div>
      )}
      <div className="mt-3">
        <Field label={isExp ? "Erfolge / Aufgaben (eine pro Zeile)" : "Details (eine pro Zeile)"}>
          <TextArea
            rows={Math.max(2, (item[listKey] || []).length)}
            value={lines(item[listKey])}
            onChange={(e) => onChange({ ...item, [listKey]: fromLines(e.target.value) })}
          />
        </Field>
      </div>
      <div className="mt-2 flex justify-end">
        <Button variant="danger" icon={Trash2} onClick={onRemove} className="px-2 py-1 text-xs">
          Entfernen
        </Button>
      </div>
    </div>
  );
}

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [parseRun, setParseRun] = useState(null); // Live-Schritte des CV-Parsers
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const fileRef = useRef();

  const [settings, setSettings] = useState(null);

  useEffect(() => {
    api.get("/api/profile").then(setProfile).catch((e) => setError(e.message));
    api.get("/api/settings").then(setSettings).catch(() => {});
  }, []);

  const data = profile?.data || {};
  const goals = profile?.goals || {};
  const hasData = Object.keys(data).length > 0;

  const update = (patch) => {
    setProfile((p) => ({ ...p, ...patch }));
    setDirty(true);
    setSaved(false);
  };
  const setData = (k, v) => update({ data: { ...data, [k]: v } });
  const setGoals = (k, v) => update({ goals: { ...goals, [k]: v } });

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

  const parse = () =>
    run("parse", async () => {
      const rid = newRunId();
      setParseRun(rid);
      setProfile(await api.post(`/api/profile/parse?run_id=${rid}`));
      setDirty(false);
    });

  const upload = (file) =>
    run("upload", async () => {
      const fd = new FormData();
      fd.append("file", file);
      await api.post("/api/profile/cv", fd);
      const rid = newRunId();
      setParseRun(rid);
      setProfile(await api.post(`/api/profile/parse?run_id=${rid}`));
      setDirty(false);
    });

  const save = () =>
    run("save", async () => {
      setProfile(await api.put("/api/profile", { data, goals }));
      setDirty(false);
      setSaved(true);
    });

  if (!profile)
    return (
      <>
        <PageHeader title="Profil" />
        <div>{error ? <ErrorBox>{error}</ErrorBox> : <PageSkeleton />}</div>
      </>
    );

  const p = data.personal || {};
  const skills = data.skills || {};
  const demo = Boolean(settings?.demo_mode);
  const MASKED = { email: settings?.demo_personal?.email, phone: settings?.demo_personal?.phone, address: settings?.demo_personal?.address };
  const edu = (data.education || [])[0];
  const name = [p.first_name, p.last_name].filter(Boolean).join(" ") || "Dein Profil";
  const avatar = `${(p.first_name || "?")[0]}${(p.last_name || "")[0] || ""}`.toUpperCase();

  const toggleDemo = () =>
    run("demo", async () => {
      setSettings(await api.put("/api/settings", { demo_mode: !demo }));
      window.dispatchEvent(new Event("settings-changed")); // Sidebar sofort aktualisieren
    });

  return (
    <>
      <PageHeader title="Profil" subtitle="Strukturiertes Profil aus dem Lebenslauf. Alles editierbar – Grundlage für Match-Score und Anschreiben.">
        <input ref={fileRef} type="file" accept="application/pdf" hidden onChange={(e) => e.target.files[0] && upload(e.target.files[0])} />
        <Button variant="secondary" icon={FileUp} loading={busy === "upload"} onClick={() => fileRef.current.click()}>CV hochladen</Button>
        <Button variant="secondary" icon={Sparkles} loading={busy === "parse"} disabled={!profile.cv_available} onClick={parse}>{hasData ? "Neu analysieren" : "CV analysieren"}</Button>
        <Button icon={Save} loading={busy === "save"} disabled={!dirty} onClick={save}>{saved ? "Gespeichert" : "Speichern"}</Button>
      </PageHeader>

      <div className="space-y-5">
        <ErrorBox>{error}</ErrorBox>
        {parseRun && <AgentRun runId={parseRun} size="compact" title="Lebenslauf analysieren" />}

        {/* Profilkarte */}
        <UICard className="flex flex-wrap items-center gap-5 px-6 py-5">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#6366F1,#22D3EE)] text-xl font-bold text-white">{avatar}</div>
          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold text-ink">{name}</div>
            <div className="mt-0.5 text-sm text-muted">{edu ? `${edu.degree}${edu.institution ? ` · ${edu.institution}` : ""}` : "Noch kein Studium erfasst"}</div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(goals.roles || []).map((r) => <Badge key={r} tone="accent">{r}</Badge>)}
              {goals.timeframe && <Badge tone="info">{goals.timeframe}</Badge>}
            </div>
          </div>
          <div className="rounded-[12px] border border-line bg-page px-4 py-3">
            <label className="flex cursor-pointer items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={demo}
                onClick={toggleDemo}
                disabled={busy === "demo"}
                className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", demo ? "bg-accent" : "bg-[#CBD2DE]")}
              >
                <span className={cn("absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform", demo && "translate-x-5")} />
              </button>
              <span>
                <span className="block text-sm font-semibold text-ink">Demo-Modus</span>
                <span className="block text-xs text-muted">Telefon, Adresse, E-Mail als Platzhalter</span>
              </span>
            </label>
          </div>
        </UICard>
        {demo && (
          <div className="flex items-start gap-2 rounded-[12px] border border-accent-line bg-accent-soft px-4 py-3 text-[13px] text-accent-hover">
            <EyeOff size={15} className="mt-0.5 shrink-0" />
            Demo-Modus aktiv: Kontaktdaten werden in der App, in neu erzeugten PDFs und beim Ausfüllen durch Platzhalter ersetzt. Deine echten Daten bleiben gespeichert. Für echte Bewerbungen ausschalten.
          </div>
        )}

        {!hasData && (
          <EmptyState
            icon={Sparkles}
            title="Noch kein Profil"
            text={profile.cv_available ? "Lebenslauf liegt unter data/cv.pdf. Gemini liest ihn aus und baut daraus dein Profil." : "Lade deinen Lebenslauf als PDF hoch. Gemini liest ihn aus und baut daraus dein Profil."}
            action={profile.cv_available ? "CV analysieren" : undefined}
            onAction={parse}
          />
        )}

        <div className="grid items-start gap-5 xl:grid-cols-3">
          {hasData && (
            <div className="space-y-4 xl:col-span-2">
              <Section title="Persönliche Daten" defaultOpen meta={demo ? "Demo-Modus" : null}>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {PERSONAL.map(([k, label]) =>
                    demo && MASKED[k] ? (
                      <Field key={k} label={label}>
                        <Input value={MASKED[k]} readOnly className="bg-page text-muted" title="Im Demo-Modus ausgeblendet" />
                      </Field>
                    ) : (
                      <Field key={k} label={label}>
                        <Input value={p[k] || ""} onChange={(e) => setData("personal", { ...p, [k]: e.target.value })} />
                      </Field>
                    )
                  )}
                </div>
                <div className="mt-4">
                  <Field label="Kurzprofil">
                    <TextArea rows={3} value={data.summary || ""} onChange={(e) => setData("summary", e.target.value)} />
                  </Field>
                </div>
              </Section>

              {[
                ["experience", "Berufserfahrung", Briefcase, { company: "", role: "", achievements: [] }, "Station"],
                ["education", "Ausbildung", GraduationCap, { institution: "", degree: "", details: [] }, "Eintrag"],
              ].map(([key, title, Icon, empty, unit]) => (
                <Section
                  key={key}
                  icon={Icon}
                  title={title}
                  meta={`${(data[key] || []).length} ${unit}${(data[key] || []).length === 1 ? "" : unit === "Station" ? "en" : "e"}`}
                  preview={(data[key] || []).map((x) => (key === "experience" ? x.company : x.institution)).filter(Boolean).join(" · ")}
                  action={<Button variant="ghost" icon={Plus} className="h-8 text-xs" onClick={() => setData(key, [...(data[key] || []), empty])}>Hinzufügen</Button>}
                >
                  <div className="space-y-4">
                    {(data[key] || []).map((item, i) => (
                      <Station key={i} item={item} kind={key} onChange={(v) => setData(key, data[key].map((x, j) => (j === i ? v : x)))} onRemove={() => setData(key, data[key].filter((_, j) => j !== i))} />
                    ))}
                  </div>
                </Section>
              ))}

              <Section title="Skills & Erfolge" meta={`${Object.values(skills).flat().length} Skills`} preview={(skills.technical || []).slice(0, 5).join(" · ")}>
                <div className="grid gap-4 md:grid-cols-2">
                  {[["technical", "Fachlich"], ["software", "Software"], ["languages", "Sprachen"], ["other", "Sonstiges"]].map(([k, label]) => (
                    <Field key={k} label={label}>
                      <TagInput value={skills[k] || []} onChange={(v) => setData("skills", { ...skills, [k]: v })} />
                    </Field>
                  ))}
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <Field label="Erfolge / Auszeichnungen (eine pro Zeile)">
                    <TextArea rows={4} value={lines(data.achievements)} onChange={(e) => setData("achievements", fromLines(e.target.value))} />
                  </Field>
                  <Field label="Zertifikate (eine pro Zeile)">
                    <TextArea rows={4} value={lines(data.certifications)} onChange={(e) => setData("certifications", fromLines(e.target.value))} />
                  </Field>
                </div>
              </Section>
            </div>
          )}

          <div className="space-y-4">
            <Section title="Ziele" defaultOpen>
              <div className="space-y-4">
                <Field label="Zielrollen"><TagInput value={goals.roles || []} onChange={(v) => setGoals("roles", v)} placeholder="z. B. M&A" /></Field>
                <Field label="Branchen"><TagInput value={goals.industries || []} onChange={(v) => setGoals("industries", v)} placeholder="z. B. Banking" /></Field>
                <Field label="Regionen"><ToggleChips options={REGIONS} value={goals.regions || []} onChange={(v) => setGoals("regions", v)} /></Field>
                <Field label="Vertragsart"><ToggleChips options={CONTRACTS} value={goals.contract_types || []} onChange={(v) => setGoals("contract_types", v)} /></Field>
                <Field label="Unternehmensgröße"><ToggleChips options={SIZES} value={goals.company_size || []} onChange={(v) => setGoals("company_size", v)} /></Field>
                <Field label="Zeitraum"><Input value={goals.timeframe || ""} placeholder="z. B. Praktikum ab März 2027" onChange={(e) => setGoals("timeframe", e.target.value)} /></Field>
              </div>
            </Section>

            <Section title="Regeln für Anschreiben" meta={`${(goals.rules || []).length} Regeln`} defaultOpen>
              <TextArea rows={4} value={lines(goals.rules)} onChange={(e) => setGoals("rules", fromLines(e.target.value))} />
              <p className="mt-2 text-xs text-muted">Eine Regel pro Zeile. Der Schreib-Agent hält sich an diese Vorgaben.</p>
            </Section>
          </div>
        </div>
      </div>
    </>
  );
}

/** Einklappbare Karte: Kopf mit Titel, Kurzinfo und Vorschau im eingeklappten Zustand. */
function Section({ title, icon: Icon, meta, preview, action, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <UICard>
      <div className="flex items-center gap-3 px-[22px] py-3.5">
        <button type="button" onClick={() => setOpen(!open)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left" aria-expanded={open}>
          <ChevronDown size={16} className={cn("shrink-0 text-muted transition-transform", !open && "-rotate-90")} />
          {Icon && <Icon size={16} className="shrink-0 text-ink-2" />}
          <span className="text-base font-bold text-ink">{title}</span>
          {meta && <span className="num shrink-0 rounded-md bg-chip px-1.5 py-0.5 text-[11px] font-semibold text-muted">{meta}</span>}
          {!open && preview && <span className="truncate text-[13px] text-muted">{preview}</span>}
        </button>
        {open && action}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="border-t border-line-soft px-[22px] py-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </UICard>
  );
}
