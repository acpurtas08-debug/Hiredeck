// Nimmt die App-Szenen für das HireDeck-Video auf: echtes Chrome (GPU für 3D), 1920×1080,
// Bildschirm-Stream über das Chrome DevTools Protocol -> MP4 (ffmpeg aus Remotion).
// Aufruf:  node record/record.mjs [szene …]     (ohne Argument: alle Szenen)
// Während der Aufnahme ist der Demo-Modus an (Platzhalter statt echter Kontaktdaten).
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const APP = "http://localhost:3000";
const API = "http://127.0.0.1:8000";
const ROOT = path.resolve("record");
const CLIPS = path.resolve("public/clips");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FFMPEG = path.resolve("node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe");
fs.mkdirSync(CLIPS, { recursive: true });

const api = async (method, url, body) => {
  const r = await fetch(API + url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${await r.text()}`);
  return r.json();
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- Aufnahme
async function record(page, name, fn) {
  const dir = path.join(ROOT, "frames", name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", async (f) => {
    const file = path.join(dir, `f${String(frames.length).padStart(5, "0")}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const t0 = Date.now() / 1000;
  console.log(`● ${name} …`);
  try {
    await fn();
  } finally {
    await cdp.send("Page.stopScreencast").catch(() => {});
  }
  const tEnd = Date.now() / 1000;
  if (!frames.length) return console.warn(`  keine Frames für ${name}`);
  // Bildfolge mit echten Zeitabständen -> konstante 30 fps
  const list = frames.map((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].t : tEnd;
    return `file '${f.file.replace(/\\/g, "/")}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`;
  });
  list.push(`file '${frames.at(-1).file.replace(/\\/g, "/")}'`);
  const listFile = path.join(dir, "list.txt");
  fs.writeFileSync(listFile, list.join("\n"));
  const out = path.join(CLIPS, `${name}.mp4`);
  execFileSync(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", listFile,
    "-r", "30", "-fps_mode", "cfr", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", out], { stdio: "ignore", cwd: path.dirname(FFMPEG) });
  console.log(`  ✓ ${name}.mp4 (${(tEnd - t0).toFixed(1)} s, ${frames.length} Frames)`);
}

async function smoothScroll(page, to, ms = 1500) {
  await page.evaluate(([to, ms]) => new Promise((done) => {
    const from = window.scrollY;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      window.scrollTo(0, from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  }), [to, ms]);
}

async function scrollToText(page, text, ms = 1400, offset = 90) {
  const y = await page.evaluate(([text, offset]) => {
    const el = [...document.querySelectorAll("h1,h2,h3")].find((h) => h.textContent.trim().startsWith(text));
    return el ? el.getBoundingClientRect().top + window.scrollY - offset : null;
  }, [text, offset]);
  if (y != null) await smoothScroll(page, y, ms);
}

async function typeSlow(page, locator, text) {
  await locator.click();
  for (const ch of text) {
    await page.keyboard.type(ch);
    await sleep(28 + Math.random() * 30);
  }
}

// ---------------------------------------------------------------- Szenen
const SCENES = {
  async command(page) {
    await page.goto(APP + "/");
    await page.waitForTimeout(800);
    await record(page, "command", async () => {
      await page.waitForTimeout(3500); // KPIs zählen hoch
      await page.getByRole("button", { name: "Jetzt scannen" }).click();
      await page.waitForTimeout(5000);
      await scrollToText(page, "Agenten-Netzwerk", 1600, 380);
      await page.waitForTimeout(9000);
      await smoothScroll(page, 0, 1400);
      await page.waitForTimeout(1500);
    });
  },

  async radar(page) {
    await page.goto(APP + "/stellen");
    await page.waitForTimeout(2500);
    await record(page, "radar", async () => {
      await page.waitForTimeout(2000);
      await smoothScroll(page, 520, 2200);
      await page.waitForTimeout(800);
      await smoothScroll(page, 0, 1200);
      await page.getByRole("button", { name: "Tabelle", exact: true }).click();
      await page.waitForTimeout(2600);
      await page.getByRole("button", { name: "Karte", exact: true }).click();
      await page.waitForTimeout(4500);
    });
    await page.getByRole("button", { name: "Karten", exact: true }).click();
  },

  async application(page) {
    // Testbewerbung für einen Top-Treffer – wird danach wieder gelöscht
    const dash = await api("GET", "/api/dashboard");
    // Stelle, für die noch nie Unterlagen erzeugt wurden (sonst kommt alles aus dem Cache)
    const job = dash.top_jobs.find((j) => !j.application && /KKR|Triton/.test(j.company)) || dash.top_jobs.find((j) => !j.application);
    const app = await api("POST", "/api/applications", { job_id: job.id });
    try {
      await page.goto(`${APP}/bewerbungen/${app.id}`);
      await page.waitForTimeout(2500);
      await record(page, "application", async () => {
        await page.waitForTimeout(1200);
        await page.getByRole("button", { name: "Generieren", exact: true }).first().click();
        await page.waitForFunction(() => /Anschreiben und Lebenslauf (für|erstellt)/.test(document.body.innerText) && !document.body.innerText.includes("Verbinde mit dem Agenten"), null, { timeout: 120000 });
        await page.waitForTimeout(4500);
        const panel = page.locator("[role=dialog]").first();
        await panel.evaluate((el) => el.querySelector("[class*=overflow-y-auto]")?.scrollBy({ top: 500, behavior: "smooth" })).catch(() => {});
        await page.waitForTimeout(3000);
      });
    } finally {
      await api("DELETE", `/api/applications/${app.id}`).catch(() => {});
    }
  },

  async pipeline(page) {
    // Kanban mit allen Kategorien, dann Freigeben -> PDFs/DOCX. Testbewerbung wird danach gelöscht.
    const dash = await api("GET", "/api/dashboard");
    const job = dash.top_jobs.find((j) => !j.application && /KKR|Triton/.test(j.company)) || dash.top_jobs.find((j) => !j.application);
    const app = await api("POST", "/api/applications", { job_id: job.id });
    try {
      await api("POST", `/api/applications/${app.id}/generate`);
      await page.goto(`${APP}/bewerbungen`);
      await page.waitForTimeout(2500);
      await record(page, "pipeline", async () => {
        await page.waitForTimeout(3200); // Kanban: Entdeckt → … → Angebot / Absage
        await page.goto(`${APP}/bewerbungen/${app.id}`);
        await page.waitForTimeout(1800);
        await page.getByRole("button", { name: "Freigeben", exact: true }).click();
        await page.waitForFunction(() => document.body.innerText.includes("Erneut freigeben"), null, { timeout: 120000 });
        await page.waitForTimeout(2600);
        // PDF im Chrome-Viewer zeigen (das Backend liefert sie als Download -> über Blob-Adresse öffnen)
        await page.evaluate(async (url) => {
          const buf = await (await fetch(url)).arrayBuffer();
          location.href = URL.createObjectURL(new Blob([buf], { type: "application/pdf" }));
        }, `${API}/api/applications/${app.id}/files/letter_pdf`).catch(() => {});
        await page.waitForTimeout(4000);
      });
    } finally {
      await api("DELETE", `/api/applications/${app.id}`).catch(() => {});
    }
  },

  async autofill(page) {
    // Echtes Ausfüll-Skript der Chrome-Erweiterung (extension/fill.js) auf dem Demo-Formular,
    // mit dem Paket einer freigegebenen Bewerbung – genau das, was die Erweiterung auch tut.
    const apps = await api("GET", "/api/applications");
    const app = apps.find((a) => a.approved) || apps.find((a) => a.status === "Freigegeben");
    if (!app) throw new Error("Keine freigegebene Bewerbung für die Autofill-Szene");
    const pkg = await api("GET", `/api/applications/${app.id}/autofill`);
    pkg.uploads = {};
    for (const k of ["cv_pdf", "letter_pdf"]) {
      if (pkg.files?.[k]) {
        const buf = Buffer.from(await (await fetch(`${API}/api/applications/${app.id}/files/${k}`)).arrayBuffer());
        pkg.uploads[k] = { name: pkg.files[k].name, base64: buf.toString("base64") };
      }
    }
    await page.goto(`${API}/demo/bewerbungsformular`);
    await page.waitForTimeout(1500);
    // sichtbarer Mauszeiger (der Bildschirm-Stream zeigt keinen)
    await page.addScriptTag({ content: `
      const c = document.createElement('div');
      c.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;width:26px;height:26px;pointer-events:none;transition:transform .05s linear;background:url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2726%27 height=%2726%27 viewBox=%270 0 24 24%27><path d=%27M3 2l7 19 2.5-7.5L20 11z%27 fill=%27white%27 stroke=%27black%27 stroke-width=%271.5%27/></svg>") no-repeat';
      document.body.appendChild(c);
      addEventListener('mousemove', e => c.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)');` });
    await page.mouse.move(1500, 200);
    await record(page, "autofill", async () => {
      await page.waitForTimeout(1200);
      await page.mouse.move(1700, 90, { steps: 12 }); // "Erweiterung anklicken"
      await page.waitForTimeout(400);
      await page.addScriptTag({ path: path.resolve("../extension/fill.js") });
      await page.evaluate((p) => window.__bcFill(p), pkg);
      await page.evaluate(() => window.__bcToast?.("HireDeck: Formular ausgefüllt – bitte prüfen und selbst absenden."));
      await page.waitForTimeout(2200);
      const h = await page.evaluate(() => document.body.scrollHeight - innerHeight);
      await smoothScroll(page, h, 2600);
      await page.waitForTimeout(400);
      const btn = await page.evaluate(() => {
        const b = [...document.querySelectorAll("button, input[type=submit]")].find((x) => /absenden|submit|senden/i.test(x.textContent + " " + x.value));
        if (!b) return null;
        const r = b.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (btn) {
        await page.mouse.move(btn.x - 140, btn.y + 120, { steps: 6 });
        await page.mouse.move(btn.x - 6, btn.y + 4, { steps: 28 });
      }
      await page.waitForTimeout(2200); // Cursor wartet vor "Absenden" – du klickst selbst
    });
  },

  async prep_overview(page) {
    await page.goto(APP + "/vorbereitung/1");
    await page.waitForTimeout(3000);
    await record(page, "prep_overview", async () => {
      await page.waitForTimeout(1500);
      const h = await page.evaluate(() => document.body.scrollHeight - innerHeight);
      await smoothScroll(page, Math.min(h, 2600), 5000);
      await page.waitForTimeout(600);
      await smoothScroll(page, 0, 1800);
      await page.waitForTimeout(800);
    });
  },

  async prep_live(page) {
    await page.goto(APP + "/vorbereitung/1");
    await page.waitForTimeout(2500);
    page.once("dialog", (d) => d.accept());
    await record(page, "prep_live", async () => {
      await page.getByRole("button", { name: "Aktualisieren" }).click();
      await page.waitForFunction(() => document.body.innerText.includes("Recherche und Vorbereitung abgeschlossen"), null, { timeout: 240000 });
      await page.waitForTimeout(2500);
      await scrollToText(page, "Firmen-Briefing", 1400);
      await page.waitForTimeout(2500);
      await scrollToText(page, "Top-", 1600);
      await page.waitForTimeout(2500);
    });
  },

  async interview(page) {
    // frisches englisches Panel-Interview (Demo-Stelle) vorbereiten
    let iv = await api("POST", "/api/interviews", { job_id: (await api("GET", "/api/interviews/options"))[0].id, language: "en", demo: true, panel: true });
    for (let i = 0; i < 60 && iv.status === "preparing"; i++) {
      await sleep(3000);
      iv = await api("GET", `/api/interviews/${iv.id}`);
    }
    if (iv.status !== "ready") throw new Error(`Interview nicht bereit: ${iv.status} ${iv.error}`);
    fs.writeFileSync(path.join(ROOT, "interview_id.txt"), String(iv.id));
    await page.goto(`${APP}/interview/${iv.id}/raum`);
    // 3D-Avatare + Kokoro-Stimme laden (beim ersten Mal Modell-Download)
    const ready = () => page.waitForFunction(() => {
      const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Interview starten"));
      return b && !b.disabled && !document.body.innerText.includes("wird geladen");
    }, null, { timeout: 900000 });
    await ready();
    await page.waitForTimeout(4000); // Kokoro-Laden startet erst, wenn die Avatare stehen
    await ready();
    await page.getByRole("button", { name: "Nur Text" }).click();
    await page.waitForTimeout(1000);
    await record(page, "interview", async () => {
      await page.waitForTimeout(2500); // Totale des Raums
      await page.getByRole("button", { name: "Interview starten" }).click();
      const input = page.getByPlaceholder("Antwort eintippen und Enter drücken");
      const waitListening = () => page.waitForFunction(() => {
        const i = document.querySelector('input[placeholder^="Antwort eintippen"]');
        return i && !i.disabled && !document.body.innerText.includes("Interviewer spricht");
      }, null, { timeout: 120000 });
      await waitListening();
      await page.waitForTimeout(600);
      await typeSlow(page, input, "Yes, thank you – the train ride from St. Gallen was easy.");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(9000); // Bestätigung + Firmenvorstellung (Anfang)
      await page.getByRole("button", { name: "Unterbrechen" }).click().catch(() => {});
      await waitListening();
      await typeSlow(page, input, "In my M&A internship I worked on two sell-side mandates for family-owned companies, mainly on valuation and the teaser.");
      await page.keyboard.press("Enter");
      await page.waitForTimeout(1500);
      await waitListening();
      await page.waitForTimeout(1200);
    });
  },

  async report(page) {
    const id = fs.readFileSync(path.join(ROOT, "interview_id.txt"), "utf8").trim();
    if (!page.url().includes(`/interview/${id}/raum`)) throw new Error("Report-Szene braucht die laufende Interview-Szene davor");
    await page.evaluate(() => (window.confirm = () => true));
    await record(page, "report", async () => {
      await page.getByRole("button", { name: "Beenden" }).click();
      await page.waitForURL(/\/bericht$/, { timeout: 180000 });
      await page.waitForTimeout(3500);
      await scrollToText(page, "Zeitachse", 1600, 300);
      await page.waitForTimeout(2500);
    });
  },
};

// ---------------------------------------------------------------- Ablauf
const wanted = process.argv.slice(2);
const order = wanted.length ? wanted : Object.keys(SCENES);
const settings = await api("GET", "/api/settings");
await api("PUT", "/api/settings", { demo_mode: true });
const ctx = await chromium.launchPersistentContext(path.join(ROOT, "profile"), {
  executablePath: CHROME,
  headless: false,
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  locale: "de-CH",
  permissions: ["microphone"],
  args: ["--autoplay-policy=no-user-gesture-required", "--window-size=1920,1080", "--hide-scrollbars", "--force-device-scale-factor=1"],
});
const page = ctx.pages()[0] || (await ctx.newPage());
await page.addInitScript(() => {
  // Uhrzeit im Aufnahme-Browser auf 10:30 (Begrüssung "Guten Morgen" statt "Gute Nacht")
  const target = new Date();
  target.setHours(10, 30, 0, 0);
  const offset = target.getTime() - Date.now();
  const RealDate = Date;
  class ShiftedDate extends RealDate {
    constructor(...a) {
      super(...(a.length ? a : [RealDate.now() + offset]));
    }
    static now() {
      return RealDate.now() + offset;
    }
  }
  window.Date = ShiftedDate;
  localStorage.setItem("interview_settings", JSON.stringify({ rate: 1.1, silenceMs: 800, interrupt: false, debug: false, room3d: true, webcam: false, headtts: false }));
});
try {
  for (const name of order) {
    if (!SCENES[name]) throw new Error(`Unbekannte Szene: ${name}`);
    await SCENES[name](page);
  }
} finally {
  await api("PUT", "/api/settings", { demo_mode: settings.demo_mode }).catch(() => {});
  await ctx.close();
}
console.log("Fertig. Clips in public/clips/");
