import { useEffect, useRef, useState } from "react";
import { FileUp, GraduationCap, Plus, Save, Sparkles, Trash2, Briefcase } from "lucide-react";
import PageHeader from "../components/PageHeader.jsx";
import { Button, Card, ErrorBox, Field, Input, TagInput, TextArea, ToggleChips } from "../components/ui.jsx";
import { api } from "../api.js";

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
    <div className="rounded-lg border border-slate-200 p-4">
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
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const fileRef = useRef();

  useEffect(() => {
    api.get("/api/profile").then(setProfile).catch((e) => setError(e.message));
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
      setProfile(await api.post("/api/profile/parse"));
      setDirty(false);
    });

  const upload = (file) =>
    run("upload", async () => {
      const fd = new FormData();
      fd.append("file", file);
      await api.post("/api/profile/cv", fd);
      setProfile(await api.post("/api/profile/parse"));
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
        <div className="p-8">{error ? <ErrorBox>{error}</ErrorBox> : <p className="text-sm text-slate-500">Lade …</p>}</div>
      </>
    );

  const p = data.personal || {};
  const skills = data.skills || {};

  return (
    <>
      <PageHeader title="Profil" subtitle="Strukturiertes Profil aus dem Lebenslauf. Alles editierbar – Grundlage für Match-Score und Anschreiben.">
        <div className="flex items-center gap-2">
          <input ref={fileRef} type="file" accept="application/pdf" hidden onChange={(e) => e.target.files[0] && upload(e.target.files[0])} />
          <Button variant="secondary" icon={FileUp} loading={busy === "upload"} onClick={() => fileRef.current.click()}>
            CV hochladen
          </Button>
          <Button variant="secondary" icon={Sparkles} loading={busy === "parse"} disabled={!profile.cv_available} onClick={parse}>
            {hasData ? "Neu analysieren" : "CV analysieren"}
          </Button>
          <Button icon={Save} loading={busy === "save"} disabled={!dirty} onClick={save}>
            {saved ? "Gespeichert" : "Speichern"}
          </Button>
        </div>
      </PageHeader>

      <div className="space-y-6 p-8">
        <ErrorBox>{error}</ErrorBox>

        {!hasData && (
          <Card>
            <div className="flex flex-col items-center py-10 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <Sparkles size={22} />
              </div>
              <h3 className="font-semibold">Noch kein Profil</h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">
                {profile.cv_available
                  ? "Lebenslauf liegt unter data/cv.pdf. Gemini liest ihn aus und baut daraus dein Profil."
                  : "Lade deinen Lebenslauf als PDF hoch. Gemini liest ihn aus und baut daraus dein Profil."}
              </p>
              <Button className="mt-5" icon={Sparkles} loading={busy === "parse"} disabled={!profile.cv_available} onClick={parse}>
                CV analysieren
              </Button>
            </div>
          </Card>
        )}

        <div className="grid gap-6 xl:grid-cols-3">
          {hasData && (
            <div className="space-y-6 xl:col-span-2">
              <Card title="Persönliche Daten">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {PERSONAL.map(([k, label]) => (
                    <Field key={k} label={label}>
                      <Input value={p[k] || ""} onChange={(e) => setData("personal", { ...p, [k]: e.target.value })} />
                    </Field>
                  ))}
                </div>
                <div className="mt-4">
                  <Field label="Kurzprofil">
                    <TextArea rows={3} value={data.summary || ""} onChange={(e) => setData("summary", e.target.value)} />
                  </Field>
                </div>
              </Card>

              {[
                ["experience", "Berufserfahrung", Briefcase, { company: "", role: "", achievements: [] }],
                ["education", "Ausbildung", GraduationCap, { institution: "", degree: "", details: [] }],
              ].map(([key, title, Icon, empty]) => (
                <Card
                  key={key}
                  title={
                    <span className="flex items-center gap-2">
                      <Icon size={16} /> {title}
                    </span>
                  }
                  action={
                    <Button variant="ghost" icon={Plus} className="px-2 py-1 text-xs" onClick={() => setData(key, [...(data[key] || []), empty])}>
                      Hinzufügen
                    </Button>
                  }
                >
                  <div className="space-y-4">
                    {(data[key] || []).map((item, i) => (
                      <Station
                        key={i}
                        item={item}
                        kind={key}
                        onChange={(v) => setData(key, data[key].map((x, j) => (j === i ? v : x)))}
                        onRemove={() => setData(key, data[key].filter((_, j) => j !== i))}
                      />
                    ))}
                  </div>
                </Card>
              ))}

              <Card title="Skills & Erfolge">
                <div className="grid gap-4 md:grid-cols-2">
                  {[
                    ["technical", "Fachlich"],
                    ["software", "Software"],
                    ["languages", "Sprachen"],
                    ["other", "Sonstiges"],
                  ].map(([k, label]) => (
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
              </Card>
            </div>
          )}

          <div className="space-y-6">
            <Card title="Ziele">
              <div className="space-y-4">
                <Field label="Zielrollen">
                  <TagInput value={goals.roles || []} onChange={(v) => setGoals("roles", v)} placeholder="z. B. M&A" />
                </Field>
                <Field label="Branchen">
                  <TagInput value={goals.industries || []} onChange={(v) => setGoals("industries", v)} placeholder="z. B. Banking" />
                </Field>
                <Field label="Regionen">
                  <ToggleChips options={REGIONS} value={goals.regions || []} onChange={(v) => setGoals("regions", v)} />
                </Field>
                <Field label="Vertragsart">
                  <ToggleChips options={CONTRACTS} value={goals.contract_types || []} onChange={(v) => setGoals("contract_types", v)} />
                </Field>
                <Field label="Unternehmensgröße">
                  <ToggleChips options={SIZES} value={goals.company_size || []} onChange={(v) => setGoals("company_size", v)} />
                </Field>
                <Field label="Zeitraum">
                  <Input value={goals.timeframe || ""} placeholder="z. B. Praktikum ab März 2027" onChange={(e) => setGoals("timeframe", e.target.value)} />
                </Field>
              </div>
            </Card>

            <Card title="Regeln für Anschreiben">
              <TextArea rows={4} value={lines(goals.rules)} onChange={(e) => setGoals("rules", fromLines(e.target.value))} />
              <p className="mt-2 text-xs text-slate-500">Eine Regel pro Zeile. Der Schreib-Agent hält sich an diese Vorgaben.</p>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
