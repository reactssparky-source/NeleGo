import { tr, kn } from "../i18n";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { RouteChoice } from "./RoutePlanner";
import {
  LocateFixed,
  Route,
  ShoppingBasket,
  Hospital,
  Pill,
  CircleParking,
  GlassWater,
  Bus,
  ExternalLink,
} from "lucide-react";
import type { StaySpot } from "./stays/types";
import type { MapSite } from "../data/mapSites";
import { googleDirections } from "../data/directions";
export type NearbyItem = {
  id: string;
  name: string;
  kind: string;
  category: string;
  guideId: string | null;
  source: string | null;
  coordinates: [number, number];
  distanceKm: number;
};
export type NearbyResult = {
  origin: { id: string | null; name: string; coordinates: [number, number] };
  radiusKm: number;
  items: NearbyItem[];
  hasMore: boolean;
  offset: number;
  limit: number;
};
const filters = [
  ["all", "All mapped places"],
  ["grocery", "Groceries"],
  ["medical", "Clinics & hospitals"],
  ["hospital", "Hospitals"],
  ["clinic", "Clinics & doctors"],
  ["medicines", "Pharmacies"],
  ["dental", "Dental clinics"],
  ["parking", "Parking"],
  ["toilets", "Public toilets"],
  ["drinking-water", "Drinking water"],
  ["transit", "Public transport"],
  ["rail", "Railway stations"],
  ["bus-stop", "Bus stops"],
  ["bus-station", "Bus stations"],
  ["taxi", "Taxi stands"],
  ["charging-station", "EV charging"],
  ["market", "Markets"],
  ["bakery", "Bakeries"],
  ["bank", "Banks"],
  ["police", "Police stations"],
  ["post-office", "Post offices"],
  ["information", "Visitor information"],
  ["bicycle-parking", "Cycle parking"],
  ["locality", "Towns & neighbourhoods"],
  ["temple", "Temples"],
  ["waterfall", "Waterfalls"],
  ["beach", "Beaches"],
  ["historical", "Historical sites"],
  ["fort", "Forts"],
  ["palace", "Palaces"],
  ["garden", "Parks and gardens"],
  ["museum", "Museums"],
  ["viewpoint", "Viewpoints"],
  ["reservoir", "Reservoirs"],
  ["wildlife-sanctuary", "Wildlife sanctuaries"],
  ["hill-station", "Hill stations"],
  ["stays", "All directory stays"],
  ["hotel", "Hotels"],
  ["homestay", "Homestays"],
  ["resort", "Resorts"],
  ["rooms", "Rooms"],
  ["pg", "PGs"],
  ["cafe", "Cafés"],
  ["restaurant", "Restaurants and fast food"],
  ["atm", "ATMs"],
  ["fuel", "Fuel stations"],
];
const distance = (n: number) => (n < 1 ? Math.round(n * 1000) + " m" : n.toFixed(2) + " km");
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export default function NearbySearch({
  spot,
  sites,
  result,
  onResult,
  onRoute,
  onViewMap,
  override,
  onResetSpot,
  onOpen,
}: {
  spot: StaySpot;
  sites: MapSite[];
  result: NearbyResult | null;
  override: boolean;
  onResetSpot: () => void;
  onViewMap: () => void;
  onRoute: (choice: RouteChoice) => void;
  onResult: (r: NearbyResult | null) => void;
  onOpen: (id: string) => void;
}) {
  const [radius, setRadius] = useState("5"),
    [category, setCategory] = useState("all"),
    [origin, setOrigin] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [nearest, setNearest] = useState<NearbyItem | null>(null);
  const current = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = useRef({ query: "", name: "" });
  function cancel() {
    if (timer.current !== null) clearTimeout(timer.current);
    current.current?.abort();
  }
  function reset() {
    cancel();
    setBusy(false);
    setMessage("");
    setNearest(null);
    onResult(null);
  }
  useEffect(() => {
    reset();
    setOrigin(override ? spot.label : "");
    if (override) {
      setCategory("all");
      setRadius("5");
      timer.current = setTimeout(() => search(spot.label, "all", "5"), 180);
    }
    return cancel;
  }, [spot.coordinates[0], spot.coordinates[1], spot.label, override]);
  async function request(params: URLSearchParams, label: string) {
    cancel();
    const c = new AbortController();
    current.current = c;
    setBusy(true);
    setMessage("");
    setNearest(null);
    async function load(q: URLSearchParams): Promise<NearbyResult> {
      const response = await fetch("/api/nearby?" + q, { signal: c.signal });
      const data = await response.json();
      if (!response.ok)
        throw Error(data.error || "Couldn’t look up nearby places. Please try again.");
      if (label) data.origin.name = label;
      return data;
    }
    try {
      const data = await load(params);
      if (c.signal.aborted) return;
      last.current = { query: params.toString(), name: label };
      onResult(data);
      setBusy(false);
      // A wider search is only a hint. Never include outside matches in the selected radius.
      if (!data.items.length && !data.offset && data.radiusKm < 500) {
        const wider = new URLSearchParams(params);
        wider.set("radiusKm", "500");
        wider.set("limit", "1");
        const suggestion = await load(wider).catch(() => null);
        if (!c.signal.aborted) setNearest(suggestion?.items[0] || null);
      }
    } catch (e) {
      if (!c.signal.aborted) {
        onResult(null);
        setMessage(e instanceof Error ? e.message : tr("Please try the search again."));
      }
    } finally {
      if (!c.signal.aborted) setBusy(false);
    }
  }
  function search(text = origin, filter = category, range = radius) {
    const value = Number(range);
    if (!Number.isFinite(value) || value < 0.001 || value > 500) return;
    const q = new URLSearchParams({
      radiusKm: range,
      category: filter === "stays" ? "all" : filter,
      kind: filter === "stays" ? "stay" : "all",
      limit: "8",
      excludeCenter: "true",
    });
    const key = normalize(text);
    // Monument pins can differ from the centre of the town in the parent guide.
    const exact = sites.find((s) => normalize(s.name) === key || normalize(tr(s.name)) === key);
    const guide = sites.find(
      (s) => normalize(s.guide.name) === key || normalize(tr(s.guide.name)) === key,
    );
    const district = sites.filter(
      (s) => normalize(s.guide.district) === key || normalize(tr(s.guide.district)) === key,
    );
    const point =
      !key || key === normalize(spot.label)
        ? spot
        : exact
          ? { coordinates: exact.coordinates, label: exact.name }
          : null;
    if (point) {
      q.set("lat", String(point.coordinates[0]));
      q.set("lng", String(point.coordinates[1]));
    } else if (guide) q.set("origin", guide.guide.id);
    else if (district.length) {
      setMessage("Choose a starting point in " + district[0].guide.district + ".");
      return;
    } else q.set("origin", text.trim());
    void request(q, point?.label || "");
  }
  function change(text: string, filter: string, range: string) {
    reset();
    setOrigin(text);
    setCategory(filter);
    setRadius(range);
    if (Number(range) < 0.001 || Number(range) > 500) return;
    timer.current = setTimeout(() => search(text, filter, range), text === origin ? 220 : 440);
  }
  function page(offset: number) {
    const params = new URLSearchParams(last.current.query);
    params.set("offset", String(offset));
    void request(params, last.current.name);
  }
  const districtChoices = sites.filter((s) =>
    [s.guide.district, tr(s.guide.district)].map(normalize).includes(normalize(origin)),
  );
  const nextRadius = nearest ? Math.min(500, Math.ceil(nearest.distanceKm * 10) / 10) : 0;
  const filterName = filters.find((f) => f[0] === category)?.[1] || "Places";
  return (
    <section id="around-this-place" className="nearby-search" aria-labelledby="nearby-heading">
      <h3 id="nearby-heading">
        <LocateFixed size={23} aria-hidden="true" /> {tr("Around this place")}{" "}
      </h3>
      <div className="service-picks">
        {(
          [
            ["grocery", ShoppingBasket],
            ["medical", Hospital],
            ["medicines", Pill],
            ["parking", CircleParking],
            ["drinking-water", GlassWater],
            ["transit", Bus],
          ] as const
        ).map(([key, Icon]) => (
          <button
            type="button"
            key={key}
            aria-pressed={category === key}
            onClick={() => change(origin, category === key ? "all" : key, radius)}
          >
            <Icon size={16} />
            {tr(filters.find((f) => f[0] === key)![1])}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          cancel();
          search();
        }}
      >
        <label>
          {" "}
          {tr("Search from")}{" "}
          <input
            list="map-origins"
            type="search"
            maxLength={180}
            autoComplete="off"
            value={origin}
            placeholder={tr(spot.label)}
            onChange={(e) => change(e.target.value, category, radius)}
          />
        </label>
        <datalist id="map-origins">
          {sites.map((s) => (
            <option key={s.guide.id} value={tr(s.name)}>
              {s.guide.district}
            </option>
          ))}
        </datalist>
        <label>
          {" "}
          {tr("Look for")}{" "}
          <select value={category} onChange={(e) => change(origin, e.target.value, radius)}>
            {filters.map(([key, label]) => (
              <option key={key} value={key}>
                {tr(label)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {" "}
          {tr("Radius in km")}{" "}
          <input
            type="number"
            step="any"
            min=".001"
            max="500"
            required
            value={radius}
            onChange={(e) => change(origin, category, e.target.value)}
          />
        </label>
        <button className="button primary" disabled={busy}>
          {busy ? tr("Searching…") : tr("Find nearby")}
        </button>
      </form>
      <div className="radius-picks">
        {[1, 5, 10, 20, 50].map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={Number(radius) === n}
            onClick={() => change(origin, category, String(n))}
          >
            {n} {tr("km")}{" "}
          </button>
        ))}
        {(result || message || busy) && (
          <button
            type="button"
            className="nearby-clear"
            onClick={() => {
              reset();
              onResetSpot();
              setOrigin("");
              setCategory("all");
              setRadius("5");
            }}
          >
            {" "}
            {tr("Clear search")}{" "}
          </button>
        )}
      </div>
      <div role="status">
        {message ||
          (busy
            ? tr("Looking nearby…")
            : result
              ? kn
                ? tr(result.origin.name) +
                  " ಸುತ್ತ " +
                  result.radiusKm +
                  " ಕಿ.ಮೀ. ವ್ಯಾಪ್ತಿಯಲ್ಲಿ " +
                  (result.items.length
                    ? result.offset +
                      1 +
                      "–" +
                      (result.offset + result.items.length) +
                      " · ನೇರ ಅಂತರ"
                    : tr(filterName) + " ವಿಭಾಗದಲ್ಲಿ ಫಲಿತಾಂಶಗಳಿಲ್ಲ.")
                : result.items.length
                  ? "Showing " +
                    (result.offset + 1) +
                    "–" +
                    (result.offset + result.items.length) +
                    " within " +
                    result.radiusKm +
                    " km of " +
                    result.origin.name +
                    " · straight-line distance."
                  : "No matches for “" +
                    filterName +
                    "” within " +
                    result.radiusKm +
                    " km of " +
                    result.origin.name +
                    " in this directory."
              : "")}
      </div>
      {message &&
        districtChoices.map((s) => (
          <button
            type="button"
            className="text-button district-choice"
            key={s.guide.id}
            onClick={() => change(s.name, category, radius)}
          >
            {tr(s.name)} →
          </button>
        ))}
      {nearest && result && !result.items.length && (
        <div className="nearest-tip">
          <span>
            {" "}
            {tr("Closest mapped match ·")} <strong>{nearest.name}</strong> (
            {distance(nearest.distanceKm)})
          </span>
          <button
            className="text-button"
            onClick={() => change(origin, category, String(nextRadius))}
          >
            {" "}
            {tr("Search within")} {nextRadius} {tr("km →")}{" "}
          </button>
        </div>
      )}
      {result && !result.items.length && category !== "all" && (
        <button
          className="text-button show-all-nearby"
          onClick={() => change(origin, "all", radius)}
        >
          {" "}
          {tr("See all categories in this radius →")}{" "}
        </button>
      )}
      {result && result.items.length > 0 && (
        <>
          <button className="nearby-view-map text-button" onClick={onViewMap}>
            {" "}
            {tr("View numbered pins on map ↑")}{" "}
          </button>
          <ul>
            {result.items.map((p, i) => (
              <li key={p.kind + p.id}>
                <b className="result-no">{result.offset + i + 1}</b>
                <span>
                  <strong>{tr(p.name)}</strong>
                  <small>
                    {tr(p.category.replaceAll("-", " "))} · {distance(p.distanceKm)}
                  </small>
                </span>
                {p.guideId ? (
                  <button className="text-button" onClick={() => onOpen(p.guideId!)}>
                    {" "}
                    {tr("Guide")}{" "}
                  </button>
                ) : p.source ? (
                  <a href={p.source} target="_blank" rel="noreferrer">
                    {" "}
                    {tr("Source")}{" "}
                  </a>
                ) : null}
                <div className="nearby-actions">
                  <button
                    className="nearby-route"
                    aria-label={tr("Show route") + " · " + p.name}
                    onClick={() => onRoute({ start: result.origin, end: p })}
                  >
                    <Route size={15} /> {tr("Show route")}
                  </button>
                  <a
                    href={googleDirections(result.origin.coordinates, p.coordinates)}
                    className="nearby-drive"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={"Google Maps directions to " + p.name}
                  >
                    Google Maps <ExternalLink size={13} />
                  </a>
                </div>
              </li>
            ))}
          </ul>
          {(result.offset > 0 || result.hasMore) && (
            <div className="nearby-pages">
              {result.offset > 0 && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => page(Math.max(0, result.offset - result.limit))}
                >
                  {" "}
                  {tr("Previous places")}{" "}
                </button>
              )}
              {result.hasMore && (
                <button
                  className="text-button"
                  disabled={busy}
                  onClick={() => page(result.offset + result.limit)}
                >
                  {" "}
                  {tr("More places")}{" "}
                </button>
              )}
            </div>
          )}
        </>
      )}
      <small className="nearby-credit">
        {" "}
        {tr("Local directory · ©")}{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap contributors
        </a>{" "}
        {tr(". Some places may be missing or have changed.")}{" "}
      </small>
    </section>
  );
}
