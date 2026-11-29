// HeadTTS (met4citizen, MIT): neuronale Kokoro-Stimme direkt im Browser (WebGPU, sonst WASM) –
// kostenlos, ohne Key. Liefert Audio + Wort- und Visem-Zeiten für exaktes Lip-Sync mit TalkingHead.
// Nur für englische Interviews im 3D-Raum; sonst bleibt es bei speechSynthesis.
// Einmaliger Download: Modell von HuggingFace (ca. 330 MB, danach im Browser-Cache), Bibliothek vom CDN.
// Es werden nur Modelldateien geladen – kein Text verlässt den Rechner.

export const VOICES = { f: "af_bella", m: "am_fenrir" };

let client = null;
let connecting = null;
let lock = Promise.resolve(); // setup()+synthesize() nacheinander (Client ist zustandsbehaftet)
const cache = new Map();

/** HeadTTS laden (einmal pro Seite). onProgress(0..1) während des Modell-Downloads. */
export function loadHeadTTS({ audioCtx, onProgress } = {}) {
  if (client) return Promise.resolve(client);
  connecting ||= (async () => {
    // liegt in public/ (Worker + Sprachmodul werden relativ dazu geladen) -> zur Laufzeit importieren
    const url = new URL("/headtts/modules/headtts.mjs", window.location.origin).href;
    const { HeadTTS } = await import(/* @vite-ignore */ url);
    const h = new HeadTTS({
      endpoints: ["webgpu", "wasm"],
      audioCtx,
      languages: ["en-us"],
      voices: Object.values(VOICES),
      dtypeWebgpu: "fp32",
      dtypeWasm: "q4",
    });
    await h.connect(null, (ev) => {
      if (ev?.lengthComputable && ev.total) onProgress?.(ev.loaded / ev.total);
    });
    client = h;
    return h;
  })();
  connecting.catch(() => {
    connecting = null;
  });
  return connecting;
}

/** Text synthetisieren (mit Cache). Gibt die Audio-Teile im TalkingHead-Format zurück. */
export function synth(text, { voice = VOICES.m, speed = 1 } = {}) {
  const key = `${voice}|${speed}|${text}`;
  if (cache.has(key)) return cache.get(key);
  const p = lock.then(async () => {
    await client.setup({ voice, language: "en-us", speed, audioEncoding: "wav" });
    const msgs = await client.synthesize({ input: text });
    const parts = msgs.filter((m) => m.type === "audio").map((m) => m.data);
    if (!parts.length) throw new Error("HeadTTS lieferte kein Audio");
    return parts;
  });
  lock = p.catch(() => undefined);
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  return p;
}

/** Sätze für eine Gesprächseröffnung vorab erzeugen (Cache wärmen). */
export async function warmup(texts, opts) {
  for (const t of texts) {
    try {
      await synth(t, opts);
    } catch {
      /* unkritisch */
    }
  }
}

/**
 * Sprach-Warteschlange mit HeadTTS – gleiche Schnittstelle wie createSpeechQueue (speech.js):
 * add(text, {speaker, gender, onStart, onBoundary, onEnd}), close(cb), cancel(), busy.
 * Abgespielt wird über den TalkingHead-Avatar des Sprechers (Audio + exaktes Lip-Sync).
 */
export function createHeadQueue({ getHead, getHeads, speed = 1, onSynthTime }) {
  let chain = Promise.resolve();
  let pending = 0;
  let closed = false;
  let cancelled = false;
  let onDrained = null;

  const drained = () => {
    if (closed && pending === 0 && !cancelled) {
      const cb = onDrained;
      onDrained = null;
      cb?.();
    }
  };

  return {
    add(text, opts = {}) {
      if (cancelled || !text?.trim()) return;
      pending += 1;
      const voice = VOICES[opts.gender === "f" ? "f" : "m"];
      const cached = cache.has(`${voice}|${speed}|${text}`);
      const t0 = performance.now();
      const parts = synth(text, { voice, speed });
      if (!cached) parts.then(() => onSynthTime?.(performance.now() - t0), () => {});
      const finish = () => {
        pending -= 1;
        drained();
      };
      chain = chain.then(async () => {
        let datas;
        try {
          datas = await parts;
        } catch {
          datas = null;
        }
        if (cancelled) return;
        const head = getHead(opts.speaker ?? 0);
        if (!datas?.length || !head) {
          opts.onStart?.();
          opts.onEnd?.();
          return finish();
        }
        let offset = 0;
        let charBase = 0;
        datas.forEach((d, n) => {
          const markers = [];
          const mtimes = [];
          if (n === 0) {
            markers.push(() => !cancelled && opts.onStart?.());
            mtimes.push(0);
          }
          // Wortgrenzen -> Untertitel-Fortschritt
          (d.words || []).forEach((w, k) => {
            const idx = text.indexOf(w.trim(), offset);
            if (idx >= 0) offset = idx + w.trim().length;
            const at = idx >= 0 ? idx : charBase;
            markers.push(() => !cancelled && opts.onBoundary?.(at));
            mtimes.push(d.wtimes[k]);
          });
          charBase = offset;
          if (n === datas.length - 1) {
            const dur = d.audio?.duration ? d.audio.duration * 1000 : (d.wtimes?.at(-1) || 0) + (d.wdurations?.at(-1) || 0);
            markers.push(() => {
              if (cancelled) return;
              opts.onEnd?.();
              finish();
            });
            mtimes.push(dur);
          }
          try {
            if (head.audioCtx?.state === "suspended") head.audioCtx.resume();
            head.speakAudio({ ...d, markers, mtimes });
          } catch {
            if (n === datas.length - 1) {
              opts.onEnd?.();
              finish();
            }
          }
        });
      });
    },
    close(cb) {
      closed = true;
      onDrained = cb;
      drained();
    },
    cancel() {
      cancelled = true;
      for (const h of getHeads()) {
        try {
          h?.stopSpeaking();
        } catch {
          /* ignore */
        }
      }
    },
    get busy() {
      return pending > 0;
    },
  };
}
