import { api } from "../api.js";

/** "Jetzt scannen": startet alle Tracker (Suche + Match-Score laufen im Hintergrund). */
export async function scanAll() {
  const trackers = await api.get("/api/trackers");
  await Promise.all(trackers.map((t) => api.post(`/api/trackers/${t.id}/run`).catch(() => null)));
  return trackers.length;
}

export const openCommandPalette = () => window.dispatchEvent(new Event("open-command-palette"));
