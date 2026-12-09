import { addBase, withLeaflet } from "./mapBase";
import type { RouteChoice } from "./RoutePlanner";
import { tr } from "../i18n";
("use client");
import { useEffect, useRef, useState } from "react";
import { Crosshair, Minus, Plus, Layers3, MapPin, ArrowUpRight } from "lucide-react";
import type { Destination } from "../types/destination";
import type { Stay, StaySpot } from "./stays/types";
function labelText(value: string) {
  const node = document.createElement("span");
  node.textContent = value;
  return node;
}
import { googleDirections } from "../data/directions";
import type { NearbyResult } from "./NearbySearch";
import type { MapSite } from "../data/mapSites";
const noStays: Stay[] = [];
type Props = {
  onRoute: (choice: RouteChoice) => void;
  districtSites?: MapSite[];
  onSite: (site: MapSite) => void;
  onOverview: () => void;
  radiusResult?: NearbyResult | null;
  places: Destination[];
  selected: Destination;
  onSelect: (d: Destination) => void;
  onOpen: (id: string) => void;
  stays?: Stay[];
  stayId?: string | null;
  onStaySelect?: (stay: Stay) => void;
  staySpot?: StaySpot;
  customSpot?: boolean;
  onPickSpot?: (spot: StaySpot) => void;
};
export default function KarnatakaMap({
  onRoute,
  places,
  radiusResult,
  selected,
  onSelect,
  onOpen,
  districtSites,
  onSite,
  onOverview,
  stays = noStays,
  stayId,
  onStaySelect,
  staySpot,
  customSpot,
  onPickSpot,
}: Props) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<any>(null),
    markers = useRef<any>(null),
    nearby = useRef<any>(null),
    stayMarkers = useRef<any>(null),
    searchPoint = useRef<any>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const siteRef = useRef(onSite);
  siteRef.current = onSite;
  const browsingSites = useRef(false);
  browsingSites.current = !!districtSites;
  const pickRef = useRef(onPickSpot);
  pickRef.current = onPickSpot;
  const stayRef = useRef(onStaySelect);
  stayRef.current = onStaySelect;
  const [ready, setReady] = useState(false),
    [error, setError] = useState(false),
    [showNearby, setShowNearby] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    let cancelled = false;
    let removeBase: (() => void) | undefined;
    let resizeObserver: ResizeObserver | undefined;
    function start() {
      if (cancelled || !host.current || map.current) return;
      const L = (window as any).L;
      if (!L) {
        setError(true);
        return;
      }
      const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const m = L.map(host.current, {
        zoomControl: false,
        scrollWheelZoom: false,
        attributionControl: true,
        minZoom: 5,
        maxZoom: 17,
        zoomAnimation: animate,
        fadeAnimation: animate,
        markerZoomAnimation: animate,
      });
      m.fitBounds(
        [
          [11.4, 74.0],
          [18.5, 78.65],
        ],
        { padding: [28, 28] },
      );
      removeBase = addBase(m, L);
      map.current = m;
      markers.current = L.layerGroup().addTo(m);
      nearby.current = L.layerGroup().addTo(m);
      stayMarkers.current = L.layerGroup().addTo(m);
      searchPoint.current = L.layerGroup().addTo(m);
      m.on("click", (event: any) => {
        if (browsingSites.current) return;
        const { lat, lng } = event.latlng;
        if (lat >= 11.4 && lat <= 18.6 && lng >= 74 && lng <= 78.7)
          pickRef.current?.({
            label: "Selected map point",
            coordinates: [Number(lat.toFixed(5)), Number(lng.toFixed(5))],
          });
      });
      setReady(true);
      resizeObserver = new ResizeObserver(() => {
        if (!cancelled && map.current === m) m.invalidateSize();
      });
      resizeObserver.observe(host.current);
    }
    const stop = withLeaflet(start, () => setError(true));
    return () => {
      stop();
      removeBase?.();
      cancelled = true;
      resizeObserver?.disconnect();
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const L = (window as any).L;
    markers.current.clearLayers();
    if (radiusResult) return;
    if (districtSites) {
      districtSites.forEach((site, index) => {
        const icon = L.divIcon({
          className: "heritage-map-pin",
          html: String(index + 1),
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        L.marker(site.coordinates, { icon, title: site.name, alt: site.name, keyboard: true })
          .addTo(markers.current)
          .bindTooltip(labelText(site.name), {
            direction: "top",
            offset: [0, -18],
            className: "map-label",
          })
          .on("click", () => siteRef.current(site));
      });
      return;
    }
    places.forEach((d) => {
      const icon = L.divIcon({
        className: `destination-pin ${d.category} ${selected.id === d.id ? "selected" : ""}`,
        html: '<span class="pin-center"></span>',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });
      const marker = L.marker(d.coordinates, { icon, title: d.district, keyboard: true }).addTo(
        markers.current,
      );
      marker.bindTooltip(labelText(d.district), {
        permanent: selected.id === d.id,
        direction: "right",
        offset: [14, 0],
        className: `map-label ${selected.id === d.id ? "active" : ""}`,
      });
      marker.on("click", () => {
        setShowNearby(false);
        selectRef.current(d);
      });
    });
  }, [places, ready, selected.id, districtSites, radiusResult]);
  useEffect(() => {
    if (!ready) return;
    if (districtSites) return;
    if (first.current) {
      first.current = false;
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      map.current.setView(selected.coordinates, 9);
    else map.current.flyTo(selected.coordinates, 9, { duration: 1.1 });
    setShowNearby(false);
  }, [selected.id, ready]);
  useEffect(() => {
    if (!ready || radiusResult) return;
    setShowNearby(false);
    const points = districtSites?.map((site) => site.coordinates) || [
      [11.4, 74],
      [18.5, 78.65],
    ];
    map.current.stop().fitBounds(points, {
      paddingTopLeft: [36, 66],
      paddingBottomRight: [48, 48],
      maxZoom: 15,
      animate: false,
    });
  }, [districtSites, ready, Boolean(radiusResult)]);
  useEffect(() => {
    if (!ready) return;
    const L = (window as any).L;
    nearby.current.clearLayers();
    if (showNearby && !radiusResult) {
      selected.nearby.forEach((p) => {
        L.circleMarker(p.coordinates, {
          radius: 7,
          color: "#fff",
          weight: 2,
          fillColor: "#a35e3c",
          fillOpacity: 1,
        })
          .bindTooltip(labelText(p.name), { direction: "top", className: "map-label" })
          .on("click", () => onRoute({ start: selected, end: p }))
          .addTo(nearby.current);
      });
      map.current.fitBounds([selected.coordinates, ...selected.nearby.map((p) => p.coordinates)], {
        padding: [65, 65],
        maxZoom: 12,
      });
    }
  }, [showNearby, ready, selected, radiusResult]);
  useEffect(() => {
    if (!ready) return;
    const L = (window as any).L;
    stayMarkers.current.clearLayers();
    stays.forEach((stay, index) => {
      const icon = L.divIcon({
        className: `stay-map-pin ${stay.id === stayId ? "active" : ""}`,
        html: `<span>${index + 1}</span>`,
        iconSize: [30, 34],
        iconAnchor: [15, 32],
      });
      const marker = L.marker(stay.coordinates, {
        icon,
        title: `${stay.name}, ${stay.distanceKm.toFixed(1)} km away`,
        keyboard: true,
        zIndexOffset: stay.id === stayId ? 1100 : 500,
      }).addTo(stayMarkers.current);
      const label = document.createElement("span");
      label.textContent = stay.name;
      marker.bindTooltip(label, { direction: "top", offset: [0, -28], className: "map-label" });
      marker.on("click", () => {
        stayRef.current?.(stay);
        document.getElementById("stays")?.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
          block: "start",
        });
      });
    });
  }, [ready, stays, stayId]);
  useEffect(() => {
    if (!ready || !staySpot) return;
    searchPoint.current.clearLayers();
    if (customSpot) {
      const L = (window as any).L;
      L.circleMarker(staySpot.coordinates, {
        radius: 8,
        color: "#244936",
        weight: 3,
        fillColor: "#fff",
        fillOpacity: 1,
      })
        .bindTooltip("Your stay search point", { className: "map-label", direction: "top" })
        .addTo(searchPoint.current);
    }
  }, [ready, staySpot, customSpot]);
  useEffect(() => {
    if (!ready || !stays.length || radiusResult) return;
    const L = (window as any).L;
    map.current.fitBounds(
      L.latLngBounds([
        staySpot?.coordinates || selected.coordinates,
        ...stays.map((s) => s.coordinates),
      ]),
      {
        padding: [55, 75],
        maxZoom: 13,
        animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      },
    );
  }, [ready, stays]);
  useEffect(() => {
    if (!ready || !radiusResult || !map.current) return;
    const L = (window as any).L,
      m = map.current,
      group = L.layerGroup().addTo(m);
    const ring = L.circle(radiusResult.origin.coordinates, {
      radius: radiusResult.radiusKm * 1000,
      color: "#365e49",
      weight: 2,
      dashArray: "5 6",
      fillOpacity: 0.05,
      interactive: false,
    }).addTo(group);
    L.circleMarker(radiusResult.origin.coordinates, {
      radius: 9,
      color: "#fff",
      weight: 3,
      fillColor: "#234e37",
      fillOpacity: 1,
    })
      .bindTooltip(labelText(radiusResult.origin.name))
      .addTo(group);
    radiusResult.items.forEach((p, i) => {
      const number = String(radiusResult.offset + i + 1);
      const marker = L.marker(p.coordinates, {
        icon: L.divIcon({
          className: "nearby-result-pin",
          html: number,
          iconSize: [31, 31],
          iconAnchor: [15, 15],
        }),
        title: number + ". " + p.name,
        keyboard: true,
      }).addTo(group);
      const link = document.createElement("a");
      link.href = googleDirections(radiusResult.origin.coordinates, p.coordinates);
      link.textContent = p.name + " · Google Maps ↗";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const box = document.createElement("div"),
        btn = document.createElement("button");
      btn.type = "button";
      btn.className = "popup-route";
      btn.textContent = tr("Show route") + " →";
      btn.onclick = () => onRoute({ start: radiusResult.origin, end: p });
      box.append(link, btn);
      marker.bindTooltip(labelText(p.name), { direction: "top", offset: [0, -14] }).bindPopup(box);
    });
    m.stop();
    m.fitBounds(ring.getBounds(), {
      padding: [24, 24],
      maxZoom: 16,
      animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    return () => {
      group.remove();
    };
  }, [ready, radiusResult]);
  return (
    <div className="map-panel">
      <div
        ref={host}
        className="leaflet-host"
        aria-label={tr(
          "Interactive OpenStreetMap of Karnataka. Use the destination list to explore with a keyboard.",
        )}
      />
      {!ready && (
        <div className="map-loading">
          {error
            ? tr("The map couldn’t load. You can still explore every place in the guide.")
            : tr("Finding our way through Karnataka…")}
        </div>
      )}
      <div className="map-stamp">
        <span className="live-dot" />{" "}
        {radiusResult
          ? "Around " + radiusResult.origin.name
          : districtSites
            ? districtSites[0].guide.district + " · Select a numbered pin"
            : tr("Karnataka · Choose a district")}
      </div>
      <div className="map-controls">
        <button aria-label={tr("Zoom in")} onClick={() => map.current?.zoomIn()}>
          <Plus size={19} />
        </button>
        <button aria-label={tr("Zoom out")} onClick={() => map.current?.zoomOut()}>
          <Minus size={19} />
        </button>
        <button
          aria-label={tr("Show all Karnataka destinations")}
          title={tr("Show all Karnataka")}
          onClick={() => {
            onOverview();
            setShowNearby(false);
            map.current?.fitBounds(
              [
                [11.4, 74.0],
                [18.5, 78.65],
              ],
              { padding: [28, 28] },
            );
          }}
        >
          <Crosshair size={18} />
        </button>
      </div>
      {radiusResult && (
        <button
          className="nearby-toggle active"
          onClick={() =>
            document.getElementById("around-this-place")?.scrollIntoView({ block: "start" })
          }
        >
          {" "}
          {tr("Back to results ↓")}{" "}
        </button>
      )}
      {!districtSites && !radiusResult && (
        <>
          <button
            className={`nearby-toggle ${showNearby ? "active" : ""}`}
            onClick={() => setShowNearby((v) => !v)}
            disabled={!ready}
          >
            <Layers3 size={16} />
            {showNearby ? tr("Hide nearby stops") : tr("Show nearby stops")}
          </button>
          <button
            className="map-search-area"
            disabled={!ready}
            onClick={() => {
              const center = map.current?.getCenter();
              if (center)
                pickRef.current?.({
                  label: "This map area",
                  coordinates: [Number(center.lat.toFixed(5)), Number(center.lng.toFixed(5))],
                });
            }}
          >
            <MapPin size={14} />
            Find stays in this area
          </button>
          <div className="map-place-card">
            <img src={selected.image} alt="" />
            <div>
              <span className="eyebrow">A LITTLE CLOSER</span>
              <h4>{selected.name}</h4>
              <p>
                <MapPin size={12} />
                {selected.district}
              </p>
            </div>
            <button
              aria-label={`Read the ${selected.name} guide`}
              onClick={() => onOpen(selected.id)}
            >
              <ArrowUpRight size={22} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
