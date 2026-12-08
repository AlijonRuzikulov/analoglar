import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Analog, navigate } from "../model";
export function GeoMap({
  rows = [],
  point,
  onPick,
}: {
  rows?: Analog[];
  point?: [number, number];
  onPick?: (lat: number, lon: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    pick = useRef(onPick);
  pick.current = onPick;
  const [offline, setOffline] = useState(false);
  const key = JSON.stringify([
    rows.map((x) => [x.id, x.latitude, x.longitude]),
    point,
  ]);
  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, {
      scrollWheelZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    }).setView(point || [41.301, 69.265], 12);
    const tiles = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      },
    );
    tiles.on("tileerror", () => setOffline(true)).addTo(map);
    const points: L.LatLngTuple[] = [];
    for (const r of rows) {
      const pos: L.LatLngTuple = [r.latitude, r.longitude];
      points.push(pos);
      const label = document.createElement("button");
      label.textContent = r.title + " · " + r.district;
      label.onclick = () => navigate(r.id);
      L.circleMarker(pos, {
        radius: 7,
        color: "white",
        weight: 2,
        fillColor: "#265edb",
        fillOpacity: 1,
      })
        .addTo(map)
        .bindPopup(label);
    }
    if (point)
      L.circleMarker(point, {
        radius: 8,
        color: "white",
        fillColor: "#ef8d30",
        fillOpacity: 1,
      }).addTo(map);
    if (points.length)
      map.fitBounds(L.latLngBounds(points), {
        maxZoom: 15,
        padding: [25, 25],
        animate: false,
      });
    map.on("click", (e: L.LeafletMouseEvent) =>
      pick.current?.(+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)),
    );
    return () => {
      map.stop();
      map.remove();
    };
  }, [key]);
  return (
    <div className="mapWrap">
      <div ref={ref} className="map" />
      {offline && (
        <small>
          Xarita qatlami yuklanmadi. Koordinatalar va belgilar mavjud.
        </small>
      )}
    </div>
  );
}
