"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, BedDouble, Compass } from "lucide-react";
import type { Destination } from "../types/destination";
import TripTools, { type RoadLine } from "./TripTools";
import NearbySearch, { type NearbyResult } from "./NearbySearch";
import { featuredDistricts, groupMapSites, type MapSite } from "../data/mapSites";
import { type RouteChoice } from "./RoutePlanner";
import MapSiteDialog from "./MapSiteDialog";
import KarnatakaMap from "./KarnatakaMap";
import { useStays } from "./stays/useStays";
import type { Stay, StaySpot, StayKind } from "./stays/types";
import StaysExplorer from "./stays/StaysExplorer";

export default function MapJourney({
  places,
  selected,
  onSelect,
  onOpen,
  onReport,
  stayFocusKey,
}: {
  places: Destination[];
  selected: Destination;
  onSelect: (d: Destination) => void;
  onOpen: (id: string) => void;
  onReport: (id: string) => void;
  stayFocusKey: number;
}) {
  const [radiusResult, setRadiusResult] = useState<NearbyResult | null>(null);
  const [line, setLine] = useState<RoadLine | null>(null);
  const [custom, setCustom] = useState<StaySpot | null>(null),
    [stayId, setStayId] = useState<string | null>(null),
    [enabled, setEnabled] = useState(false);
  const [kind, setKind] = useState<StayKind | "all">("all");
  const container = useRef<HTMLElement>(null);
  const groups = useMemo(() => groupMapSites(places), [places]);
  const districtNames = useMemo(
    () => [
      ...featuredDistricts.filter((name) => groups.has(name)),
      ...Array.from(groups.keys())
        .filter((name) => !featuredDistricts.includes(name))
        .sort(),
    ],
    [groups],
  );
  const overview = useMemo(() => Array.from(groups.values(), (sites) => sites[0].guide), [groups]);
  const [district, setDistrict] = useState("");
  const [picked, setPicked] = useState<MapSite | null>(null);
  const [dialog, setDialog] = useState<MapSite | null>(null);
  const [showStayPins, setShowStayPins] = useState(false);
  const districtSites = district === selected.district ? groups.get(district) : undefined;
  const activeSite =
    picked && districtSites?.includes(picked) && picked.guide.id === selected.id ? picked : null;
  const spot = useMemo(
    () =>
      custom ||
      (activeSite
        ? { label: activeSite.name, coordinates: activeSite.coordinates }
        : { label: selected.name, coordinates: selected.coordinates }),
    [custom, activeSite, selected],
  );
  const sites = useMemo(
    () =>
      Array.from(groups.values())
        .flat()
        .sort((a, b) => a.name.localeCompare(b.name)),
    [groups],
  );
  const [choice, setChoice] = useState<RouteChoice | null>(null);
  function directions(next: RouteChoice) {
    setRadiusResult(null);
    setDialog(null);
    setChoice(next);
  }
  const stays = useStays(spot, enabled, kind);
  const [shown, setShown] = useState(8);
  useEffect(() => {
    setShown(8);
  }, [spot, kind, stays.criteria]);
  useEffect(() => {
    setCustom(null);
    setStayId(null);
  }, [selected.id, stayFocusKey]);
  useEffect(() => {
    const section = container.current?.querySelector("#stays");
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setEnabled(true);
        observer.disconnect();
      }
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);
  function chooseDistrict(name: string) {
    setChoice(null);
    const first = groups.get(name)?.[0];
    setDistrict(name);
    setPicked(null);
    setDialog(null);
    setCustom(null);
    setShowStayPins(false);
    setLine(null);
    setRadiusResult(null);
    if (first) onSelect(first.guide);
  }
  function openSite(site: MapSite) {
    setChoice(null);
    setRadiusResult(null);
    setLine(null);
    setStayId(null);
    setPicked(site);
    setDialog(site);
    setCustom(null);
    setShowStayPins(false);
    onSelect(site.guide);
  }
  function findStays(radius?: number, id?: string) {
    if (radius !== undefined) {
      setKind("all");
      setStayId(id || null);
      stays.setCriteria((current) => ({ ...current, radius, minPrice: "", maxPrice: "" }));
    }
    setDialog(null);
    setShowStayPins(true);
    setEnabled(true);
    requestAnimationFrame(() => {
      document.getElementById("stays-title")?.focus({ preventScroll: true });
      document.getElementById("stays")?.scrollIntoView({ block: "start" });
    });
  }
  function pickStay(stay: Stay) {
    setLine(null);
    setShowStayPins(true);
    setStayId(stay.id);
  }
  const filteredStays = useMemo(
    () => (stays.data?.properties || []).filter((p) => kind === "all" || p.kind === kind),
    [stays.data, kind],
  );
  const activeId = filteredStays.some((p) => p.id === stayId)
    ? stayId
    : filteredStays[0]?.id || null;
  // Pin exactly the rows visible in the stays section, including a selected preview result.
  const limit = Math.max(shown, filteredStays.findIndex((p) => p.id === activeId) + 1);
  const pins = useMemo(() => filteredStays.slice(0, limit), [filteredStays, limit]);
  return (
    <section className="map-section page-width" id="map" ref={container}>
      <div className="section-heading reveal">
        <div>
          <span className="eyebrow">
            <Compass size={14} /> FOLLOW YOUR OWN COMPASS
          </span>
          <h2>
            A whole state.
            <br />
            <em>Your kind of place.</em>
          </h2>
        </div>
        <p className="map-heading-copy">
          From the hills to the coastline, let one good
          <br className="desktop-br" />
          place lead you to another. Pick a pin. Begin there.
        </p>
      </div>
      <div className="map-layout reveal">
        <aside className="map-sidebar">
          <div className="map-sidebar-heading">
            <span className="eyebrow">A WORLD OF LITTLE DETOURS</span>
            <h3>Where to?</h3>
          </div>
          <label className="map-district-field">
            District
            <select
              value={districtSites ? district : ""}
              onChange={(e) => chooseDistrict(e.target.value)}
            >
              <option value="">All Karnataka</option>
              {Array.from(groups.keys())
                .sort()
                .map((name) => (
                  <option key={name}>{name}</option>
                ))}
            </select>
          </label>
          <div
            className="site-list"
            key={districtSites ? district : "overview"}
            aria-label={districtSites ? "Sites in " + district : "All Karnataka districts"}
          >
            {districtSites ? (
              <>
                <strong className="site-list-title">
                  {district} · {districtSites.length}{" "}
                  {districtSites.length === 1 ? "stop" : "stops"}
                </strong>
                {districtSites.map((site, i) => (
                  <button className="site-row" key={site.guide.id} onClick={() => openSite(site)}>
                    <img alt="" src={site.guide.image} />
                    <span>
                      <small>Pin {i + 1}</small>
                      <strong>{site.name}</strong>
                    </span>
                  </button>
                ))}
                <button className="district-back" onClick={() => chooseDistrict("")}>
                  All districts
                </button>
              </>
            ) : (
              <>
                <strong className="site-list-title">
                  Explore {districtNames.length} districts <span aria-hidden="true">↓</span>
                </strong>
                {districtNames.map((name) => (
                  <button className="site-row" key={name} onClick={() => chooseDistrict(name)}>
                    <img alt="" loading="lazy" src={groups.get(name)![0].guide.image} />
                    <span>
                      <strong>{name}</strong>
                      <small>{groups.get(name)!.length} sites</small>
                    </span>
                  </button>
                ))}
              </>
            )}
          </div>
          {activeSite && (
            <button onClick={() => findStays()} className="map-stays-shortcut">
              <BedDouble size={17} />
              <span>Stays near {activeSite.name}</span>
              <ArrowUpRight size={15} />
            </button>
          )}
        </aside>
        <KarnatakaMap
          districtSites={districtSites}
          onSite={openSite}
          onOverview={() => chooseDistrict("")}
          radiusResult={radiusResult}
          roadLine={line}
          places={overview}
          selected={selected}
          onSelect={(d) => {
            chooseDistrict(d.district);
          }}
          onOpen={onOpen}
          stays={showStayPins || (stayFocusKey > 0 && !districtSites) ? pins : undefined}
          stayId={activeId}
          onStaySelect={pickStay}
          staySpot={spot}
          customSpot={Boolean(custom)}
          onPickSpot={(next) => {
            setCustom(next);
            setShowStayPins(true);
            setStayId(null);
            setEnabled(true);
          }}
        />
      </div>
      <div className="map-under">
        <span>
          <span className="legend-dot heritage" />
          Heritage <span className="legend-dot ghats" />
          Hills & forests <span className="legend-dot coast" />
          Coast <span className="legend-dot stay" />
          Stays
        </span>
        <span>Made for wandering. Powered by OpenStreetMap.</span>
      </div>
      {dialog && (
        <MapSiteDialog
          key={dialog.guide.id}
          site={dialog}
          radius={stays.criteria.radius}
          onClose={() => setDialog(null)}
          onGuide={() => {
            setDialog(null);
            onOpen(dialog.guide.id);
          }}
          onRoute={(end) => directions({ start: dialog, end })}
          onReport={() => {
            setDialog(null);
            onReport(dialog.guide.id);
          }}
          onStays={findStays}
        />
      )}
      <NearbySearch
        spot={spot}
        originId={custom || activeSite ? undefined : selected.id}
        result={radiusResult}
        onResult={setRadiusResult}
        onLine={setLine}
        onOpen={onOpen}
      />
      <TripTools
        places={places}
        selected={selected}
        routing={{ sites, stays: filteredStays, spot, choice, onLine: setLine }}
        onOpen={onOpen}
      />
      <StaysExplorer
        onRoute={directions}
        sites={sites}
        limit={limit}
        onMore={() => setShown(limit + 8)}
        filter={kind}
        setFilter={setKind}
        spot={spot}
        model={stays}
        selectedId={activeId}
        onSelect={pickStay}
        customSpot={Boolean(custom)}
        onReset={() => setCustom(null)}
      />
    </section>
  );
}
