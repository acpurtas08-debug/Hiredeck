import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { useEffect } from "react";
import "leaflet/dist/leaflet.css";
import { Card } from "@/components/ui/card";
import { scoreTone } from "@/components/dashboard";
import { PORTAL_LABEL } from "../pages/JobRadar.jsx";

const COLOR = { ok: "#16A34A", warn: "#D97706", err: "#B42318" };

/** Gleiche Koordinaten leicht auffächern, damit mehrere Stellen am selben Ort sichtbar bleiben. */
function spread(jobs) {
  const groups = {};
  jobs.forEach((j) => {
    if (j.lat == null) return;
    const k = `${j.lat.toFixed(3)},${j.lng.toFixed(3)}`;
    (groups[k] ||= []).push(j);
  });
  const out = [];
  Object.values(groups).forEach((g) =>
    g.forEach((j, i) => {
      const r = i === 0 ? 0 : 0.012 * Math.sqrt(i);
      const a = i * 2.4; // goldener Winkel
      out.push({ ...j, plat: j.lat + r * Math.sin(a), plng: j.lng + r * Math.cos(a) * 1.4 });
    })
  );
  return out;
}

function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (points.length) map.fitBounds(points.map((p) => [p.plat, p.plng]), { padding: [40, 40], maxZoom: 11 });
  }, [points.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function RadarMap({ jobs, onApply, onOpenApp }) {
  const points = spread(jobs).sort((a, b) => (a.match_score ?? 0) - (b.match_score ?? 0)); // beste oben
  const missing = jobs.filter((j) => j.lat == null).length;
  return (
    <Card className="overflow-hidden">
      <MapContainer center={[48.5, 9.5]} zoom={6} scrollWheelZoom style={{ height: 560 }} className="z-0">
        {/* Esri "Light Gray Canvas": heller, ruhiger Kartenstil, ohne API-Key (CARTO Positron verlangt inzwischen einen Key) */}
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
          attribution="Kartendaten &copy; Esri, HERE, Garmin, &copy; OpenStreetMap-Mitwirkende"
          maxZoom={16}
        />
        <FitBounds points={points} />
        {points.map((j) => {
          const c = COLOR[scoreTone(j.match_score ?? 0)];
          return (
            <CircleMarker key={j.id} center={[j.plat, j.plng]} radius={7} pathOptions={{ color: "#fff", weight: 2, fillColor: c, fillOpacity: 0.95 }}>
              <Popup>
                <div className="min-w-[220px] font-sans">
                  <div className="text-sm font-semibold text-ink">{j.title}</div>
                  <div className="mt-0.5 text-xs text-muted">{j.company} · {(j.location || "").split(",")[0]} · {PORTAL_LABEL[j.portal] || j.portal}</div>
                  <div className="mt-1.5 text-xs">
                    Score <span className="num font-semibold" style={{ color: c }}>{j.match_score ?? "–"}</span>
                  </div>
                  <div className="mt-2 flex gap-3 text-xs font-semibold">
                    {j.url && <a href={j.url} target="_blank" rel="noreferrer">Anzeige öffnen</a>}
                    {j.application ? (
                      <button className="text-accent" onClick={() => onOpenApp(j)}>{j.application.status}</button>
                    ) : (
                      <button className="text-accent" onClick={() => onApply(j)}>Bewerben</button>
                    )}
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
      {missing > 0 && <div className="border-t border-line-soft px-4 py-2 text-xs text-muted">{missing} Stelle(n) ohne Ortsangabe auf der Karte – Koordinaten werden im Hintergrund ergänzt.</div>}
    </Card>
  );
}
