import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// shadcn/ui-Konvention: Klassen zusammenführen, Tailwind-Konflikte auflösen
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return "Gute Nacht";
  if (h < 11) return "Guten Morgen";
  if (h < 18) return "Guten Tag";
  return "Guten Abend";
}

export function relativeMinutes(iso) {
  if (!iso) return null;
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  const h = Math.round(min / 60);
  if (h < 24) return `vor ${h} Std.`;
  return `vor ${Math.round(h / 24)} Tg.`;
}

export const formatDate = (iso, opts = { day: "2-digit", month: "2-digit" }) =>
  iso ? new Date(iso).toLocaleDateString("de-CH", opts) : "–";

export const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" }) : "";
