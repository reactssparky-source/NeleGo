import { useEffect, useRef, useState, type FormEvent } from "react";
import { LocateFixed, Route } from "lucide-react";
import type { StaySpot } from "./stays/types";
import type { RoadLine } from "./TripTools";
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
  ["temple", "Temples"],
  ["waterfall", "Waterfalls"],
  ["beach", "Beaches"],
  ["historical", "Historical sites"],
  ["fort", "Forts"],
  ["palace", "Palaces"],
  ["garden", "Gardens"],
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
  ["restaurant", "Restaurants"],
  ["atm", "ATMs"],
  ["fuel", "Fuel stations"],
];
export default function NearbySearch({
  spot,
  originId,
  result,
  onResult,
  onOpen,
  onLine,
}: {
  spot: StaySpot;
  originId?: string;
  result: NearbyResult | null;
  onResult: (r: NearbyResult | null) => void;
  onOpen: (id: string) => void;
  onLine: (line: RoadLine | null) => void;
}) {
  const [radius, setRadius] = useState("1"),
    [category, setCategory] = useState("all"),
    [origin, setOrigin] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [road, setRoad] = useState("");
  const search = useRef<AbortController | null>(null),
    route = useRef<AbortController | null>(null),
    last = useRef("");
  useEffect(() => {
    search.current?.abort();
    route.current?.abort();
    setOrigin("");
    setBusy(false);
    setMessage("");
    setRoad("");
    onResult(null);
    onLine(null);
    return () => {
      search.current?.abort();
      route.current?.abort();
    };
  }, [spot.coordinates[0], spot.coordinates[1], originId, onResult, onLine]);
  async function request(query: URLSearchParams) {
    search.current?.abort();
    route.current?.abort();
    const c = new AbortController();
    search.current = c;
    setBusy(true);
    setMessage("");
    setRoad("");
    onLine(null);
    onResult(null);
    try {
      const r = await fetch("/api/nearby?" + query, { signal: c.signal }),
        data = await r.json();
      if (!r.ok) throw Error(data.error || "The nearby search could not load.");
      if (!c.signal.aborted) {
        last.current = query.toString();
        onResult(data);
      }
    } catch (e) {
      if (!c.signal.aborted) setMessage(e instanceof Error ? e.message : "Search failed.");
    } finally {
      if (!c.signal.aborted) setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const q = new URLSearchParams({
      radiusKm: radius,
      category: category === "stays" ? "all" : category,
      kind: category === "stays" ? "stay" : "all",
      limit: "8",
    });
    if (origin.trim() || originId) q.set("origin", origin.trim() || originId!);
    else {
      q.set("lat", String(spot.coordinates[0]));
      q.set("lng", String(spot.coordinates[1]));
    }
    void request(q);
  }
  function page(offset: number) {
    const q = new URLSearchParams(last.current);
    q.set("offset", String(offset));
    void request(q);
  }
  async function directions(item: NearbyItem) {
    if (!result) return;
    route.current?.abort();
    const c = new AbortController();
    route.current = c;
    setRoad("Checking the driving route…");
    onLine(null);
    const q = new URLSearchParams({ to: item.id });
    if (result.origin.id) q.set("from", result.origin.id);
    else {
      q.set("fromLat", String(result.origin.coordinates[0]));
      q.set("fromLng", String(result.origin.coordinates[1]));
    }
    try {
      const r = await fetch("/api/routes?" + q, { signal: c.signal }),
        d = await r.json();
      if (c.signal.aborted) return;
      if (d.status === "same_point") {
        setRoad("Both entries share the same map point.");
        return;
      }
      if (d.status !== "ok")
        throw Error(
          d.status === "no_route"
            ? "No connected driving route was found."
            : d.error || "Driving directions are unavailable right now.",
        );
      setRoad(
        item.name +
          " · " +
          d.distanceKm.toFixed(1) +
          " km by road · about " +
          Math.ceil(d.durationMinutes) +
          " min driving",
      );
      onLine(d.geometry.coordinates);
    } catch (e) {
      if (!c.signal.aborted) setRoad(e instanceof Error ? e.message : "Directions unavailable.");
    }
  }
  return (
    <section className="nearby-search" aria-labelledby="nearby-heading">
      <h3 id="nearby-heading">
        <LocateFixed size={23} aria-hidden="true" /> Around this place
      </h3>
      <form onSubmit={submit}>
        <label>
          Search from
          <input
            maxLength={180}
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            placeholder={spot.label}
          />
        </label>
        <label>
          Look for
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {filters.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Radius in km
          <input
            type="number"
            min=".001"
            max="500"
            step="any"
            required
            value={radius}
            onChange={(e) => setRadius(e.target.value)}
          />
        </label>
        <button className="button primary" disabled={busy}>
          {busy ? "Searching…" : "Find nearby"}
        </button>
      </form>
      <div role="status">
        {message ||
          (result
            ? (result.items.length
                ? "Showing " +
                  (result.offset + 1) +
                  "–" +
                  (result.offset + result.items.length) +
                  " within "
                : "No mapped matches within ") +
              result.radiusKm +
              " km of " +
              result.origin.name +
              " · straight-line distance."
            : "")}
      </div>
      {result?.items.length ? (
        <ul>
          {result.items.map((item) => (
            <li key={item.kind + item.id}>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {item.category.replaceAll("-", " ")} ·{" "}
                  {item.distanceKm < 1
                    ? Math.round(item.distanceKm * 1000) + " m"
                    : item.distanceKm.toFixed(2) + " km"}
                </small>
              </span>
              {item.guideId ? (
                <button type="button" className="text-button" onClick={() => onOpen(item.guideId!)}>
                  Guide
                </button>
              ) : item.source ? (
                <a href={item.source} target="_blank" rel="noreferrer">
                  Source
                </a>
              ) : null}
              <button
                className="text-button"
                type="button"
                aria-label={"Driving route to " + item.name}
                onClick={() => void directions(item)}
              >
                <Route size={15} /> Drive
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {result && (result.offset > 0 || result.hasMore) && (
        <div className="nearby-pages">
          {result.offset > 0 && (
            <button
              className="text-button"
              onClick={() => page(Math.max(0, result.offset - result.limit))}
            >
              Previous places
            </button>
          )}
          {result.hasMore && (
            <button className="text-button" onClick={() => page(result.offset + result.limit)}>
              More places
            </button>
          )}
        </div>
      )}
      <p aria-live="polite">{road}</p>
    </section>
  );
}
