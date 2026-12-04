import { useState, useEffect, useRef } from "react";
import { Route, ArrowRightLeft, ExternalLink } from "lucide-react";
import type { RoadLine } from "./TripTools";
import type { Stay, StaySpot } from "./stays/types";
import type { MapSite } from "../data/mapSites";

export type RoutePoint = { name: string; coordinates: [number, number] };
export type RouteChoice = { start: RoutePoint; end?: RoutePoint };
export const pointKey = (p: RoutePoint) => p.coordinates.join(",");
export function kmBetween(a: RoutePoint, b: RoutePoint) {
  const rad = Math.PI / 180;
  const [x, y] = a.coordinates,
    [u, v] = b.coordinates;
  const h =
    Math.sin(((x - u) * rad) / 2) ** 2 +
    Math.cos(x * rad) * Math.cos(u * rad) * Math.sin(((y - v) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export default function RoutePlanner({
  sites,
  stays,
  spot,
  choice,
  onLine,
}: {
  sites: MapSite[];
  stays: Stay[];
  spot: StaySpot;
  choice: RouteChoice | null;
  onLine: (line: RoadLine | null) => void;
}) {
  const origin = { name: spot.label, coordinates: spot.coordinates };
  const [from, setFrom] = useState<RoutePoint>(origin),
    [to, setTo] = useState<RoutePoint>();
  const [busy, setBusy] = useState(false),
    [result, setResult] = useState(""),
    [mapped, setMapped] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const ref = useRef<HTMLElement>(null);
  const entries = new Map<string, RoutePoint>();
  for (const p of [origin, ...sites, ...stays, from, ...(to ? [to] : [])])
    entries.set(pointKey(p), p);
  function clear() {
    controller.current?.abort();
    setResult("");
    setBusy(false);
    setMapped(false);
    onLine(null);
  }
  useEffect(() => {
    clear();
    setFrom({ name: spot.label, coordinates: spot.coordinates });
    setTo(undefined);
    return () => controller.current?.abort();
  }, [spot]);
  useEffect(() => {
    if (!choice) return;
    clear();
    setFrom(choice.start);
    setTo(choice.end);
    ref.current?.focus({ preventScroll: true });
    ref.current?.scrollIntoView({ block: "center" });
    if (choice.end) void draw(choice.start, choice.end);
  }, [choice]);
  async function draw(a: RoutePoint, b: RoutePoint) {
    clear();
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    const query = new URLSearchParams({
      fromLat: String(a.coordinates[0]),
      fromLng: String(a.coordinates[1]),
      toLat: String(b.coordinates[0]),
      toLng: String(b.coordinates[1]),
    });
    try {
      const r = await fetch("/api/routes?" + query, { signal: c.signal });
      const d = await r.json();
      if (c.signal.aborted) return;
      if (r.ok && d.status === "ok") {
        onLine(d.geometry.coordinates);
        setMapped(true);
        setResult(
          d.distanceKm.toFixed(1) +
            " km by road · about " +
            Math.ceil(d.durationMinutes) +
            " min by car. OSRM estimate without live traffic." +
            (d.snapMeters?.some((n: number) => n > 300)
              ? " The nearest road may be some distance from the entrance."
              : ""),
        );
      } else
        setResult(
          (d.status === "no_route"
            ? "No connected road found."
            : d.error || "Road estimates are unavailable.") +
            " The two pins are " +
            kmBetween(a, b).toFixed(1) +
            " km apart in a straight line. Open directions to check the journey.",
        );
    } catch {
      if (!c.signal.aborted)
        setResult("The route service could not be reached. Open directions to check the journey.");
    } finally {
      if (!c.signal.aborted) setBusy(false);
    }
  }
  function options(exclude?: RoutePoint) {
    const seen = new Set<string>(exclude ? [pointKey(exclude)] : []);
    const option = (p: RoutePoint) => {
      const key = pointKey(p);
      if (seen.has(key)) return null;
      seen.add(key);
      return (
        <option key={key} value={key}>
          {p.name}
        </option>
      );
    };
    return (
      <>
        {option(origin)}
        <optgroup label="Attractions">{sites.map(option)}</optgroup>
        {stays.length > 0 && (
          <optgroup label="Stays near the selected place">{stays.map(option)}</optgroup>
        )}
        {option(from)}
        {to && option(to)}
      </>
    );
  }
  const external = to
    ? "https://www.google.com/maps/dir/?" +
      new URLSearchParams({
        api: "1",
        origin: pointKey(from),
        destination: pointKey(to),
        travelmode: "driving",
      })
    : "";
  return (
    <section
      id="directions"
      className="heritage-route"
      ref={ref}
      tabIndex={-1}
      aria-labelledby="road-heading"
    >
      <h3 id="road-heading">
        <Route size={21} /> Driving route
      </h3>
      <form
        className="tour-fields"
        onSubmit={(e) => {
          e.preventDefault();
          if (to) void draw(from, to);
        }}
      >
        <label>
          From
          <select
            value={pointKey(from)}
            onChange={(e) => {
              clear();
              const p = entries.get(e.target.value)!;
              setFrom(p);
              if (to && pointKey(p) === pointKey(to)) setTo(undefined);
            }}
          >
            {options()}
          </select>
        </label>
        <button
          className="switch-route"
          type="button"
          title="Reverse route"
          aria-label="Reverse route"
          disabled={!to}
          onClick={() => {
            if (to) {
              setFrom(to);
              setTo(from);
              void draw(to, from);
            }
          }}
        >
          <ArrowRightLeft size={18} />
        </button>
        <label>
          To
          <select
            required
            value={to ? pointKey(to) : ""}
            onChange={(e) => {
              clear();
              setTo(entries.get(e.target.value));
            }}
          >
            <option value="">Choose a site or stay</option>
            {options(from)}
          </select>
        </label>
        <button className="button dark" disabled={busy || !to}>
          {busy ? "Finding route…" : "Show route"}
        </button>
      </form>
      <p aria-live="polite">
        {result || "Choose an attraction or a nearby stay for either end of the journey."}
      </p>
      <div className="directions-links">
        {mapped && (
          <button
            onClick={() =>
              document.querySelector(".map-panel")?.scrollIntoView({ block: "center" })
            }
          >
            View route on map ↑
          </button>
        )}
        {to && (
          <a target="_blank" rel="noreferrer" href={external}>
            Open directions in Google Maps <ExternalLink size={14} />
          </a>
        )}
      </div>
    </section>
  );
}
