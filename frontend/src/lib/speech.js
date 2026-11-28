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
 * Spricht Text. Callbacks: onBoundary(charIndexImGesamttext), onEnd().
 * Gibt eine cancel()-Funktion zurück.
 */
export function speak(text, { voice, language, gender, onBoundary, onEnd }) {
  const synth = window.speechSynthesis;
  if (!synth) {
    onEnd?.();
    return () => {};
  }
  synth.cancel();
  const parts = sentences(text);
  let offset = 0;
  let cancelled = false;
  let i = 0;
  // Chrome-Workaround: hängende Synthese regelmässig anstossen
  const keepAlive = setInterval(() => {
    if (synth.speaking && !synth.paused) {
      synth.pause();
      synth.resume();
    }
  }, 10000);

  const next = () => {
    if (cancelled) return;
    if (i >= parts.length) {
      clearInterval(keepAlive);
      onEnd?.();
      return;
    }
    const part = parts[i];
    const start = text.indexOf(part, offset);
    offset = start >= 0 ? start + part.length : offset;
    const u = new SpeechSynthesisUtterance(part);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || (language === "de" ? "de-DE" : "en-GB");
    u.rate = 1.02;
    // gleiche Stimme für beide? -> über die Tonhöhe unterscheiden
    u.pitch = gender === "f" ? 1.08 : 0.9;
    u.onboundary = (e) => onBoundary?.(Math.max(0, start) + (e.charIndex || 0));
    u.onend = () => {
      i += 1;
      next();
    };
    u.onerror = () => {
      i += 1;
      next();
    };
    synth.speak(u);
  };
  next();
  return () => {
    cancelled = true;
    clearInterval(keepAlive);
    synth.cancel();
  };
}

export function recognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * Spracherkennung. onText(finalText, interimText) bei jedem Update, onSilence() nach Sprechpause
 * (nur wenn silenceMs gesetzt), onError(msg).
 */
export function createRecognizer({ language, onText, onSilence, onError, silenceMs }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  let rec = null;
  let finalText = "";
  let active = false;
  let silenceTimer = null;

  const armSilence = () => {
    clearTimeout(silenceTimer);
    if (silenceMs && finalText.trim()) silenceTimer = setTimeout(() => onSilence?.(), silenceMs);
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
      onText?.(finalText.trim(), interim.trim());
      if (interim) clearTimeout(silenceTimer);
      else armSilence();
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
      return finalText.trim();
    },
    text: () => finalText.trim(),
  };
}
