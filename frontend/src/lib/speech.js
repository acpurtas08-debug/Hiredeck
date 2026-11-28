// Web Speech API (Chrome): Sprachausgabe (speechSynthesis) + Spracherkennung (SpeechRecognition).
// Kostenlos, kein Key. Die Erkennung läuft in Chrome über Googles Server.

const FEMALE = /female|frau|anna|katja|hedda|petra|helena|zira|susan|hazel|libby|sonia|aria|jenny|samantha|karen|moira|tessa|marlene|vicki|google deutsch$/i;
const MALE = /male|mann|stefan|markus|conrad|killian|david|mark|george|ryan|guy|daniel|alex|fred|yannick|hans/i;

let voicesCache = [];

export function loadVoices() {
  return new Promise((resolve) => {
    const v = window.speechSynthesis?.getVoices() || [];
    if (v.length) {
      voicesCache = v;
      return resolve(v);
    }
    window.speechSynthesis?.addEventListener("voiceschanged", () => {
      voicesCache = window.speechSynthesis.getVoices();
      resolve(voicesCache);
    }, { once: true });
    setTimeout(() => resolve(window.speechSynthesis?.getVoices() || []), 1500);
  });
}

/** Wählt für jede Person eine passende, möglichst unterschiedliche Stimme. */
export function pickVoices(language, people) {
  const prefix = language === "de" ? "de" : "en";
  const all = voicesCache.filter((v) => v.lang?.toLowerCase().startsWith(prefix));
  const used = new Set();
  // "male" steckt auch in "Female" -> weiblich zuerst prüfen
  const isF = (v) => FEMALE.test(v.name);
  const isM = (v) => !isF(v) && MALE.test(v.name);
  return people.map((p) => {
    const byGender = all.filter(p.gender === "f" ? isF : isM);
    const neutral = all.filter((v) => !(p.gender === "f" ? isM(v) : isF(v)));
    const pick = [...byGender, ...neutral, ...all].find((v) => !used.has(v.name)) || all[0] || null;
    if (pick) used.add(pick.name);
    return pick;
  });
}

/** Teilt Text in Sätze – Chrome bricht lange Äusserungen sonst nach ~15 s ab. */
function sentences(text) {
  return text.match(/[^.!?]+[.!?]*\s*/g)?.map((s) => s.trim()).filter(Boolean) || [text];
}

/**
 * Sprach-Warteschlange: Sätze werden angehängt, sobald sie vom Server kommen, und
 * nahtlos nacheinander gesprochen (keine Lücke durch cancel()).
 *   const q = createSpeechQueue({ rate, language });
 *   q.add(text, { voice, gender, onStart, onBoundary(charIdx), onEnd });
 *   q.close(onDrained)  – keine weiteren Sätze; onDrained nach dem letzten
 *   q.cancel()          – sofort verstummen (Unterbrechen, Pause)
 */
export function createSpeechQueue({ rate = 1.12, language = "de" } = {}) {
  const synth = window.speechSynthesis;
  const items = [];
  let speaking = false;
  let closed = false;
  let cancelled = false;
  let onDrained = null;
  const keepAlive = setInterval(() => {
    // Chrome-Workaround: hängende Synthese anstossen
    if (synth?.speaking && !synth.paused) {
      synth.pause();
      synth.resume();
    }
  }, 10000);

  const drained = () => {
    if (closed && !speaking && !items.length && !cancelled) {
      clearInterval(keepAlive);
      const cb = onDrained;
      onDrained = null;
      cb?.();
    }
  };

  const pump = () => {
    if (cancelled || speaking) return;
    const it = items.shift();
    if (!it) return drained();
    if (!synth) {
      it.onStart?.();
      it.onEnd?.();
      return pump();
    }
    speaking = true;
    const u = new SpeechSynthesisUtterance(it.text);
    if (it.voice) u.voice = it.voice;
    u.lang = it.voice?.lang || (language === "de" ? "de-DE" : "en-GB");
    u.rate = rate;
    // gleiche Stimme für beide? -> über die Tonhöhe unterscheiden
    u.pitch = it.gender === "f" ? 1.08 : 0.9;
    let started = false;
    u.onstart = () => {
      started = true;
      it.onStart?.();
    };
    u.onboundary = (e) => it.onBoundary?.(e.charIndex || 0);
    const done = () => {
      if (!speaking) return;
      if (!started) it.onStart?.();
      speaking = false;
      it.onEnd?.();
      pump();
    };
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
  };

  return {
    add(text, opts = {}) {
      if (cancelled || !text?.trim()) return;
      for (const part of sentences(text)) items.push({ ...opts, text: part, onStart: opts.onStart, onEnd: opts.onEnd });
      pump();
    },
    close(cb) {
      closed = true;
      onDrained = cb;
      drained();
    },
    cancel() {
      cancelled = true;
      items.length = 0;
      clearInterval(keepAlive);
      synth?.cancel();
    },
    get busy() {
      return speaking || items.length > 0;
    },
  };
}

/** Einzelner Text (Kompatibilität). Gibt cancel() zurück. */
export function speak(text, { voice, language, gender, rate, onBoundary, onEnd }) {
  const q = createSpeechQueue({ rate, language });
  let offset = 0;
  for (const part of sentences(text)) {
    const start = text.indexOf(part, offset);
    offset = start >= 0 ? start + part.length : offset;
    q.add(part, { voice, gender, onBoundary: (i) => onBoundary?.(Math.max(0, start) + i) });
  }
  q.close(onEnd);
  return () => q.cancel();
}

export function recognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * Spracherkennung. onText(finalText, interimText) bei jedem Update, onSilence() nach Sprechpause
 * (nur wenn silenceMs gesetzt), onError(msg). Der Stille-Timer startet nach JEDEM Ergebnis neu –
 * auch nach Zwischenergebnissen, sonst wartet man auf Chromes späte "final"-Meldung.
 */
export function createRecognizer({ language, onText, onSilence, onError, silenceMs }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  let rec = null;
  let finalText = "";
  let interimText = "";
  let active = false;
  let silenceTimer = null;
  let lastHeardAt = 0;

  const armSilence = () => {
    clearTimeout(silenceTimer);
    if (silenceMs && (finalText + interimText).trim()) silenceTimer = setTimeout(() => onSilence?.(), silenceMs);
  };

  const startRec = () => {
    rec = new SR();
    rec.lang = language === "de" ? "de-DE" : "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = "";
      for (let k = e.resultIndex; k < e.results.length; k++) {
        const r = e.results[k];
        if (r.isFinal) finalText += `${r[0].transcript.trim()} `;
        else interim += r[0].transcript;
      }
      interimText = interim.trim();
      lastHeardAt = performance.now();
      onText?.(finalText.trim(), interimText);
      armSilence();
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      onError?.(e.error === "not-allowed" ? "Mikrofon-Zugriff verweigert. Bitte im Browser erlauben." : `Spracherkennung: ${e.error}`);
    };
    // Chrome beendet die Erkennung gelegentlich von selbst -> weiterlaufen lassen
    rec.onend = () => {
      if (active) {
        try {
          startRec();
        } catch {
          /* ignore */
        }
      }
    };
    rec.start();
  };

  return {
    start() {
      finalText = "";
      interimText = "";
      active = true;
      try {
        startRec();
      } catch {
        /* läuft schon */
      }
    },
    stop() {
      active = false;
      clearTimeout(silenceTimer);
      try {
        rec?.stop();
      } catch {
        /* ignore */
      }
      return this.text();
    },
    /** Erkannter Text inkl. noch nicht bestätigtem Rest – für schnelles Abschicken. */
    text: () => `${finalText} ${interimText}`.replace(/\s+/g, " ").trim(),
    lastHeardAt: () => lastHeardAt,
  };
}

/**
 * Mikrofon-Pegel überwachen (für "Unterbrechen"): ruft onVoice(), wenn ~250 ms lang
 * deutlich gesprochen wird. Gibt stop() zurück.
 */
export async function watchVoice({ onVoice, threshold = 0.06, holdMs = 250 }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 1024;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  let loudSince = 0;
  let raf;
  let fired = false;
  const tick = () => {
    an.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const now = performance.now();
    if (rms > threshold) {
      loudSince ||= now;
      if (!fired && now - loudSince > holdMs) {
        fired = true;
        onVoice?.();
      }
    } else loudSince = 0;
    raf = requestAnimationFrame(tick);
  };
  tick();
  return () => {
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
    ctx.close();
  };
}
