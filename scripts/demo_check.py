"""Demo-Check: prüft vor der Präsentation alle Bereiche des Cockpits (Go/No-Go in ca. 30 s).

Aufruf (Backend und Frontend müssen laufen):  .venv\\Scripts\\python.exe scripts\\demo_check.py
Option --llm: zusätzlich einen echten Gemini-Aufruf testen.
"""
import json
import sys
import time
import urllib.request

API = "http://127.0.0.1:8000"
WEB = "http://localhost:3000"  # Vite lauscht unter Windows teils nur auf ::1 (IPv6)
results = []


def get(url, timeout=15):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        body = r.read()
        return r.status, (json.loads(body) if "json" in r.headers.get("content-type", "") else body)


def post(url, data=None, timeout=60):
    req = urllib.request.Request(url, data=json.dumps(data or {}).encode(), method="POST",
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.status, json.loads(r.read())


def check(name, fn, critical=True):
    t = time.time()
    try:
        detail = fn()
        results.append((True, name, detail, critical))
        print(f"  OK    {name:<34} {detail}  ({time.time() - t:.1f}s)")
    except Exception as e:  # noqa: BLE001
        results.append((False, name, str(e), critical))
        print(f"  {'FEHLER' if critical else 'WARN  '} {name:<34} {str(e)[:110]}")


def health():
    _, h = get(f"{API}/api/health")
    llm = h["llm"]
    assert llm["key_set"], "GEMINI_API_KEY fehlt in .env"
    assert llm["model"], "GEMINI_MODEL fehlt in .env"
    return f"Modell {llm['model']}, Ausweich {llm.get('fallback_model') or '-'}"


def frontend():
    status, body = get(WEB)
    assert status == 200 and b"<div id=\"root\">" in body, "Frontend antwortet nicht korrekt"
    _, h = get(f"{WEB}/api/health")  # Proxy Frontend -> Backend
    return "Seite + API-Proxy ok"


def profile():
    _, p = get(f"{API}/api/profile")
    assert p["data"], "Kein Profil – unter Profil den CV analysieren"
    pers = p["data"].get("personal", {})
    hint = "" if p["goals"].get("timeframe") else " | Hinweis: Zeitraum im Profil leer"
    return f"{pers.get('first_name')} {pers.get('last_name')}, {len(p['data'].get('experience', []))} Stationen{hint}"


def radar():
    _, ts = get(f"{API}/api/trackers")
    assert ts, "Kein Tracker angelegt"
    jobs = sum(t["job_count"] for t in ts)
    top = sum(t["top_count"] for t in ts)
    assert jobs > 0, "Tracker ohne Stellen – 'Jetzt aktualisieren'"
    return f"{len(ts)} Tracker, {jobs} Stellen, {top} Top-Treffer"


def applications():
    _, apps = get(f"{API}/api/applications")
    approved = [a for a in apps if a["approved"]]
    assert approved, "Keine freigegebene Bewerbung (für Autofill-Demo nötig)"
    a = approved[0]
    for kind in ("cv_pdf", "letter_pdf"):
        s, _ = get(f"{API}/api/applications/{a['id']}/files/{kind}")
        assert s == 200, f"{kind} fehlt"
    return f"{len(apps)} Bewerbungen, {len(approved)} freigegeben, PDFs ok"


def autofill():
    _, apps = get(f"{API}/api/applications")
    a = next(a for a in apps if a["approved"])
    _, pkg = get(f"{API}/api/applications/{a['id']}/autofill")
    assert pkg["fields"]["email"] and pkg["motivation"], "Autofill-Paket unvollständig"
    s, _ = get(f"{API}/demo/bewerbungsformular")
    assert s == 200
    return f"Paket für {a['job']['company']} + Demo-Formular ok"


def interview():
    _, opts = get(f"{API}/api/interviews/options")
    assert any(o["group"].startswith("Beispiel") for o in opts), "Demo-Stelle fehlt"
    _, ivs = get(f"{API}/api/interviews")
    ready = [i for i in ivs if i["status"] in ("ready", "running") and i["demo"]]
    hint = f"{len(ready)} vorbereitete Demo-Interviews" if ready else "kein vorbereitetes Interview (Vorbereitung dauert ~60 s)"
    return f"{len(opts)} Stellen wählbar, {hint}"


def gmail():
    _, s = get(f"{API}/api/mail/status")
    assert s["connected"], "Gmail nicht verbunden (Token abgelaufen? -> neu verbinden)"
    return f"verbunden ({s['email']}), letzter Sync {s.get('last_sync') or '-'}"


def llm_call():
    _, r = post(f"{API}/api/llm/test", timeout=120)
    return f"Antwort von {r['model']}"


print("\nBewerbungscockpit – Demo-Check\n")
check("Backend + Gemini-Konfiguration", health)
check("Frontend + Proxy", frontend)
check("Profil", profile)
check("Stellen-Radar", radar)
check("Bewerbungen + PDFs", applications)
check("Autofill-Paket + Demo-Formular", autofill)
check("Interview-Simulator", interview)
check("Gmail-Sync", gmail, critical=False)
if "--llm" in sys.argv:
    check("Gemini live", llm_call)

failed = [r for r in results if not r[0] and r[3]]
warned = [r for r in results if not r[0] and not r[3]]
print()
if failed:
    print(f"NO-GO: {len(failed)} Fehler – siehe oben.")
    sys.exit(1)
print("GO: alles bereit." + (f" ({len(warned)} Warnung(en))" if warned else ""))
