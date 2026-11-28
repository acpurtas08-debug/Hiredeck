"""Hilfen für die Chrome-Erweiterung: KI-Feldzuordnung + Demo-Bewerbungsformular zum gefahrlosen Testen."""
import json

from fastapi import APIRouter
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

import llm

router = APIRouter(tags=["Chrome-Erweiterung"])
ALLOWED = {"first_name", "last_name", "full_name", "email", "phone", "address", "city", "country", "linkedin",
           "motivation", "cover_letter_text"}


class Field(BaseModel):
    idx: str
    desc: str
    tag: str = ""
    type: str = ""


class MapIn(BaseModel):
    fields: list[Field]


@router.post("/api/autofill/map")
def map_fields(body: MapIn):
    """LLM-Fallback, wenn die Label-Heuristik der Erweiterung ein Feld nicht zuordnen kann."""
    fields = [f.model_dump() for f in body.fields[:40]]
    if not fields:
        return {"mapping": {}}
    try:
        res = llm.generate(f"FELDER:\n{json.dumps(fields, ensure_ascii=False)}", system=llm.load_prompt("field_mapper"),
                           json_mode=True, temperature=0.0, fast=True, max_retries=3)
    except llm.LLMError:
        return {"mapping": {}}
    mapping, used = {}, set()
    for idx, key in (res.get("mapping") or {}).items():
        if key in ALLOWED and key not in used:
            mapping[str(idx)] = key
            used.add(key)
    return {"mapping": mapping}


DEMO_FORM = """<!doctype html>
<html lang="de"><head><meta charset="utf-8"><title>Bewerbung – Limmat Corporate Finance AG</title>
<style>
 body{margin:0;font:15px/1.5 system-ui,Segoe UI,sans-serif;background:#f4f5f7;color:#1f2937}
 .top{background:#0b2545;color:#fff;padding:18px 40px;font-weight:600;letter-spacing:.02em}
 .top small{display:block;font-weight:400;color:#9fb3c8}
 .wrap{max-width:760px;margin:30px auto;background:#fff;border-radius:10px;padding:30px 40px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
 h1{font-size:22px;margin:0 0 4px} h2{font-size:15px;margin:28px 0 10px;color:#0b2545;border-bottom:1px solid #e5e7eb;padding-bottom:6px}
 .note{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;padding:8px 12px;border-radius:6px;font-size:13px}
 .row{display:grid;grid-template-columns:1fr 1fr;gap:14px} .f{margin-bottom:12px}
 label,.lbl{display:block;font-size:13px;font-weight:600;margin-bottom:4px}
 input,select,textarea{width:100%;box-sizing:border-box;padding:9px 10px;border:1px solid #cbd5e1;border-radius:6px;font:inherit}
 textarea{min-height:110px} .chk{display:flex;gap:8px;align-items:flex-start;font-size:13px} .chk input{width:auto;margin-top:4px}
 button{background:#0b2545;color:#fff;border:0;border-radius:6px;padding:12px 22px;font:inherit;font-weight:600;cursor:pointer}
 #done{display:none;background:#dcfce7;border:1px solid #86efac;padding:12px;border-radius:6px;margin-top:14px}
</style></head><body>
<div class="top">Limmat Corporate Finance AG<small>Karriere · Online-Bewerbung</small></div>
<div class="wrap">
 <h1>Praktikum M&amp;A / Corporate Finance (6 Monate)</h1>
 <p class="note">Demo-Formular des Bewerbungscockpits – fiktive Firma, nichts wird verschickt.</p>
 <form id="f">
  <h2>Persönliche Angaben</h2>
  <div class="row">
   <div class="f"><label for="salutation">Anrede</label><select id="salutation" name="salutation"><option></option><option>Frau</option><option>Herr</option><option>Divers</option></select></div>
   <div class="f"></div>
   <div class="f"><label for="fn">Vorname *</label><input id="fn" name="firstname"></div>
   <div class="f"><label for="ln">Nachname *</label><input id="ln" name="lastname"></div>
   <div class="f"><label for="em">E-Mail-Adresse *</label><input id="em" name="contact_mail" type="email"></div>
   <div class="f"><span class="lbl">Mobilnummer</span><input name="f_17" placeholder="+41 ..."></div>
  </div>
  <div class="f"><label for="str">Strasse und Hausnummer</label><input id="str" name="street"></div>
  <div class="row">
   <div class="f"><label for="plz">PLZ</label><input id="plz" name="zip"></div>
   <div class="f"><label for="ort">Ort</label><input id="ort" name="town"></div>
  </div>
  <div class="f"><label for="land">Land</label><select id="land" name="country"><option></option><option value="CH">Schweiz</option><option value="DE">Deutschland</option><option value="AT">Österreich</option><option value="OT">Anderes</option></select></div>
  <div class="f"><label for="q8341">Ihr Profil auf Karriere-Netzwerken (URL)</label><input id="q8341" name="q_8341"></div>

  <h2>Unterlagen</h2>
  <div class="f"><label for="cv">Lebenslauf (PDF) *</label><input id="cv" type="file" accept=".pdf"></div>
  <div class="f"><label for="cl">Anschreiben (PDF)</label><input id="cl" type="file" accept=".pdf"></div>
  <div class="f"><label for="zg">Zeugnisse (optional)</label><input id="zg" type="file" multiple></div>

  <h2>Fragen</h2>
  <div class="f"><label for="why">Warum möchten Sie bei Limmat Corporate Finance arbeiten? *</label><textarea id="why" name="q_why"></textarea></div>
  <div class="row">
   <div class="f"><label for="start">Frühester Eintrittstermin</label><input id="start" type="date"></div>
   <div class="f"><label for="src">Wie sind Sie auf uns aufmerksam geworden?</label><select id="src"><option></option><option>LinkedIn</option><option>jobs.ch</option><option>Hochschule</option><option>Empfehlung</option></select></div>
  </div>
  <div class="f"><label for="rem">Weitere Bemerkungen</label><textarea id="rem" name="remarks"></textarea></div>
  <div class="f chk"><input type="checkbox" id="dsg"><label for="dsg" style="font-weight:400">Ich habe die Datenschutzerklärung gelesen und akzeptiere sie. *</label></div>
  <button type="submit">Bewerbung absenden</button>
  <div id="done">Bewerbung abgeschickt (Demo) – das war ein Klick von Ihnen, nicht von der Erweiterung.</div>
 </form>
</div>
<script>
 document.getElementById('f').addEventListener('submit', e => { e.preventDefault(); document.getElementById('done').style.display = 'block'; window.__submitted = true; });
</script>
</body></html>"""


@router.get("/demo/bewerbungsformular", response_class=HTMLResponse)
def demo_form():
    return DEMO_FORM
