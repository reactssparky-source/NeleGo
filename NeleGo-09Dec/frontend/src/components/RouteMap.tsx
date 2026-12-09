import { useEffect, useRef, useState } from "react";
import { Scan, Plus, Minus, MapPin } from "lucide-react";
import { t, tr } from "../i18n";
import { addBase, withLeaflet } from "./mapBase";
import type { RoutePoint } from "./RoutePlanner";
export type Preview = {
  status: string;
  geometry?: { coordinates: [number, number][] } | null;
  durationMinutes?: number;
  distanceKm?: number;
  snapMeters?: number[];
  source?: string;
};
type Props = {
  points: (RoutePoint | undefined)[];
  road: Preview | null;
  pick: number | null;
  place: (side: number, point: RoutePoint) => void;
};
const gentle = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export default function RouteMap({ points, road, pick, place }: Props) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<any>(null),
    refit = useRef<() => void>(() => {});
  const active = useRef(pick),
    put = useRef(place);
  active.current = pick;
  put.current = place;
  const [ready, setReady] = useState(false),
    [notice, setNotice] = useState("");
  function pin(side: number, { lat, lng }: { lat: number; lng: number }) {
    if (lat < 11.4 || lat > 18.6 || lng < 74 || lng > 78.7) {
      setNotice(t("Choose a point in Karnataka.", "ಕರ್ನಾಟಕದಲ್ಲಿ ಒಂದು ಸ್ಥಳವನ್ನು ಆರಿಸಿ."));
      return false;
    }
    setNotice("");
    put.current(side, {
      name: lat.toFixed(5) + ", " + lng.toFixed(5),
      coordinates: [+lat.toFixed(6), +lng.toFixed(6)],
    });
    return true;
  }
  useEffect(() => {
    let removeBase: (() => void) | undefined, observer: ResizeObserver | undefined;
    const stop = withLeaflet(
      () => {
        if (!host.current) return;
        const L = (window as any).L;
        const m = (map.current = L.map(host.current, {
          minZoom: 6,
          maxZoom: 18,
          zoomSnap: 0.25,
          zoomControl: false,
          scrollWheelZoom: false,
          zoomAnimation: gentle(),
          fadeAnimation: gentle(),
          markerZoomAnimation: gentle(),
          maxBounds: [
            [9, 71],
            [21, 82],
          ],
        }));
        m.setView(
          points[0]?.coordinates || points[1]?.coordinates || [14.9, 76.4],
          points.some(Boolean) ? 13 : 7,
        );
        removeBase = addBase(m, L);
        m.on("click", (e: any) => {
          if (active.current !== null) pin(active.current, e.latlng);
        });
        observer = new ResizeObserver(() => {
          m.invalidateSize();
          refit.current();
        });
        observer.observe(host.current);
        setReady(true);
      },
      () => setNotice(t("Reload to open the map.", "ನಕ್ಷೆ ತೆರೆಯಲು ಪುಟವನ್ನು ಮರುಲೋಡ್ ಮಾಡಿ.")),
    );
    return () => {
      stop();
      removeBase?.();
      observer?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const m = map.current,
      L = (window as any).L;
    const layer = L.layerGroup().addTo(m);
    const line = road?.geometry?.coordinates.map(([lng, lat]) => [lat, lng]) || [];
    const bounds = L.latLngBounds(line);
    const strokes: any[] = [];
    function weights() {
      const px = Math.min(7, Math.max(4.5, 4.5 + (m.getZoom() - 9) * 0.33));
      strokes.forEach((s, i) => s.setStyle({ weight: px + [6, 4, 0][i] }));
    }
    if (line.length) {
      for (const [color, opacity, className] of [
        ["#163963", 0.2, "road-shadow"],
        ["#fffefb", 0.98, "road-edge"],
        ["#285dd0", 1, "journey-line"],
      ]) {
        strokes.push(
          L.polyline(line, {
            color,
            opacity,
            className,
            smoothFactor: 0.4,
            lineCap: "round",
            lineJoin: "round",
            interactive: false,
          }).addTo(layer),
        );
      }
      weights();
      m.on("zoomend", weights);
      for (const pos of [line[0], line[line.length - 1]])
        L.circleMarker(pos, {
          radius: 4,
          color: "#fff",
          weight: 2,
          fillColor: "#285dd0",
          fillOpacity: 1,
          interactive: false,
        }).addTo(layer);
    }
    points.forEach((p, i) => {
      if (!p) return;
      bounds.extend(p.coordinates);
      const label = (i ? "B" : "A") + " · " + tr(p.name);
      const marker = L.marker(p.coordinates, {
        title: label,
        draggable: true,
        autoPan: true,
        keyboard: true,
        icon: L.divIcon({
          className: "route-pin pin-" + i,
          html: i ? "<b>B</b>" : "<b>A</b>",
          iconSize: [34, 40],
          iconAnchor: [17, 40],
        }),
      }).addTo(layer);
      const el = document.createElement("span");
      el.textContent = tr(p.name);
      marker.bindTooltip(el, { direction: "top", offset: [0, -39] });
      marker.on("dragend", () => {
        if (!pin(i, marker.getLatLng())) marker.setLatLng(p.coordinates);
      });
    });
    refit.current = () => {
      if (!bounds.isValid()) return;
      m.stop();
      if (points.filter(Boolean).length < 2)
        m.setView(bounds.getCenter(), Math.max(12, Math.min(15, m.getZoom())), { animate: false });
      else
        m.fitBounds(bounds, {
          paddingTopLeft: [40, 76],
          paddingBottomRight: [60, 46],
          maxZoom: 17,
          animate: gentle(),
          duration: 0.42,
        });
    };
    refit.current();
    return () => {
      m.off("zoomend", weights);
      layer.remove();
      refit.current = () => {};
    };
  }, [ready, points, road]);
  useEffect(() => {
    setNotice("");
  }, [pick, points]);
  return (
    <div className={"route-map map-panel" + (pick === null ? "" : " placing-pin")}>
      <div
        className="leaflet-host"
        ref={host}
        aria-label={t("Driving route map", "ಪ್ರಯಾಣ ಮಾರ್ಗದ ನಕ್ಷೆ")}
        role="region"
      />
      {(notice || pick !== null) && (
        <div className="pin-prompt" role="status">
          <MapPin size={16} />
          {notice ||
            (pick === 0
              ? t("Tap the map to place A", "A ಗುರುತಿಸಲು ನಕ್ಷೆಯನ್ನು ಒತ್ತಿ")
              : t("Tap the map to place B", "B ಗುರುತಿಸಲು ನಕ್ಷೆಯನ್ನು ಒತ್ತಿ"))}
        </div>
      )}
      <div className="drive-controls">
        <button
          type="button"
          title={t("Fit route", "ಮಾರ್ಗವನ್ನು ತೋರಿಸಿ")}
          aria-label={t("Fit route", "ಮಾರ್ಗವನ್ನು ತೋರಿಸಿ")}
          onClick={() => refit.current()}
        >
          <Scan size={19} />
        </button>
        <button type="button" aria-label={tr("Zoom in")} onClick={() => map.current?.zoomIn()}>
          <Plus size={19} />
        </button>
        <button type="button" aria-label={tr("Zoom out")} onClick={() => map.current?.zoomOut()}>
          <Minus size={19} />
        </button>
      </div>
    </div>
  );
}
