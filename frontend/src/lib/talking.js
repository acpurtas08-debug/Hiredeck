// TalkingHead (met4citizen, MIT) als 3D-Avatar mit Lip-Sync.
// Die Stimme kommt weiter von speechSynthesis (kostenlos). Weil Chrome dafür kein Audio liefert,
// bekommt TalkingHead pro Satz einen stummen Audio-Puffer mit geschätzten Wortzeiten –
// gestartet genau dann, wenn die Sprachausgabe den Satz beginnt, gestoppt, wenn sie endet.

// Beispiel-Avatare aus dem TalkingHead-Repo (nicht-kommerzielle Nutzung, siehe README)
export const AVATARS = {
  f: {
    url: "/avatars/brunette.glb",
    body: "F",
  },
  m: {
    url: "/avatars/avatarsdk.glb",
    body: "M",
    retarget: {
      Neck: { z: -0.01, rx: -0.15 }, Neck1: { z: -0.01, rx: -0.15 }, Neck2: { z: -0.01, rx: -0.15 },
      LeftShoulder: { rz: -0.3 }, RightShoulder: { rz: 0.3 },
      scaleToEyesLevel: 1.0, origin: { y: -0.1 },
    },
    baseline: { headRotateX: -0.04, eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05 },
  },
};

let modPromise = null;
function loadModules() {
  modPromise ||= Promise.all([
    import("@met4citizen/talkinghead"),
    import("@met4citizen/talkinghead/modules/lipsync-de.mjs"),
    import("@met4citizen/talkinghead/modules/lipsync-en.mjs"),
  ]);
  return modPromise;
}

/** Avatar in einen DOM-Knoten laden. onProgress(0..1). */
export async function createHead(node, { gender = "m", language = "de", onProgress } = {}) {
  const [{ TalkingHead }, { LipsyncDe }, { LipsyncEn }] = await loadModules();
  const head = new TalkingHead(node, {
    lipsyncModules: [], // Module werden unten direkt gesetzt (dynamischer Import klappt im Bundle nicht)
    lipsyncLang: language,
    cameraView: "upper",
    cameraRotateEnable: false,
    cameraPanEnable: false,
    cameraZoomEnable: false,
    modelFPS: 30,
    modelPixelRatio: Math.min(1, 1.5 / (window.devicePixelRatio || 1)), // TalkingHead multipliziert mit devicePixelRatio
    avatarMood: "neutral",
    avatarIdleEyeContact: 0.65,
    avatarIdleHeadMove: 0.5,
    avatarSpeakingEyeContact: 0.7,
    avatarSpeakingHeadMove: 0.6,
    // warmes Licht passend zum Abend-Meetingraum
    lightAmbientColor: 0xffe8d0,
    lightAmbientIntensity: 1.6,
    lightDirectColor: 0xffc890,
    lightDirectIntensity: 22,
    lightSpotIntensity: 8,
    lightSpotColor: 0x88aaff,
  });
  head.lipsync = { de: new LipsyncDe(), en: new LipsyncEn() };
  const a = AVATARS[gender] || AVATARS.m;
  await head.showAvatar(
    { url: a.url, body: a.body, avatarMood: "neutral", lipsyncLang: language, retarget: a.retarget, baseline: a.baseline },
    (ev) => ev?.lengthComputable && onProgress?.(ev.loaded / ev.total),
  );
  if (head.scene) head.scene.background = null; // transparent vor dem Raum
  head.renderer?.setClearColor(0x000000, 0);
  return head;
}

/** Satz mit geschätzten Wortzeiten lippensynchron animieren (stummer Puffer, Stimme kommt aus speechSynthesis). */
export function speakSentence(head, text, { rate = 1.12, language = "de" } = {}) {
  if (!head?.audioCtx) return;
  if (head.audioCtx.state === "suspended") head.audioCtx.resume();
  const words = text.split(/\s+/).filter(Boolean);
  const wtimes = [];
  const wdurations = [];
  let t = 0;
  for (const w of words) {
    const letters = w.replace(/[^\p{L}\p{N}]/gu, "").length;
    const d = (90 + letters * 62) / rate; // grobe Sprechdauer pro Wort
    wtimes.push(t);
    wdurations.push(d);
    t += d + (/[,;:]$/.test(w) ? 160 : /[.!?]$/.test(w) ? 260 : 25) / rate;
  }
  const sr = head.audioCtx.sampleRate;
  const audio = head.audioCtx.createBuffer(1, Math.max(1, Math.ceil((sr * (t + 120)) / 1000)), sr);
  head.speakAudio({ audio, words, wtimes, wdurations }, { lipsyncLang: language });
}

export function stopSpeaking(head) {
  try {
    head?.stopSpeaking();
  } catch {
    /* ignore */
  }
}

/** Blick auf einen Bildschirmpunkt (z. B. zur anderen Person, nach unten "Notizen", zur Seite "Nachdenken"). */
export function lookAtPoint(head, x, y, ms = 1200) {
  try {
    head?.lookAt(x, y, ms);
  } catch {
    /* ignore */
  }
}

export function gesture(head, name, dur = 2) {
  try {
    head?.playGesture(name, dur);
  } catch {
    /* ignore */
  }
}

export function mood(head, m) {
  try {
    head?.setMood(m);
  } catch {
    /* ignore */
  }
}

export function disposeHead(head) {
  try {
    head?.stop();
    head?.renderer?.dispose?.();
    head?.renderer?.domElement?.remove();
  } catch {
    /* ignore */
  }
}
