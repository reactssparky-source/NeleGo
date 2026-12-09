"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StayKind, StaySpot, StayResponse, StaySearch } from "./types";

export function indiaDate(offset = 0) {
  return new Date(Date.now() + 330 * 60_000 + offset * 86_400_000).toISOString().slice(0, 10);
}
export function useStays(spot: StaySpot, enabled: boolean, kind: StayKind | "all") {
  const [criteria, setCriteria] = useState<StaySearch>(() => ({
    checkin: indiaDate(1),
    checkout: indiaDate(3),
    adults: 2,
    rooms: 1,
    radius: 20,
  }));
  const [data, setData] = useState<StayResponse | null>(null);
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const request = useRef(0);
  const lat = spot.coordinates[0],
    lng = spot.coordinates[1],
    label = spot.label;
  useEffect(() => {
    if (!enabled) return;
    const id = ++request.current,
      controller = new AbortController();
    setLoading(true);
    setError("");
    setData(null);
    const timeout = setTimeout(() => controller.abort(), 55_000);
    const params = new URLSearchParams({
      ...Object.fromEntries(Object.entries(criteria).map(([k, v]) => [k, String(v)])),
      kind,
      lat: String(lat),
      lng: String(lng),
      label,
    });
    let liveComplete = false;
    if (!criteria.minPrice && !criteria.maxPrice)
      fetch("/api/stays?" + params + "&catalogOnly=true", { signal: controller.signal })
        .then(async (r) => (r.ok ? r.json() : null))
        .then((summary) => {
          if (
            !liveComplete &&
            summary?.properties.length &&
            id === request.current &&
            !controller.signal.aborted
          )
            setData(summary);
        })
        .catch(() => {});
    fetch(`/api/stays?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const result = (await response.json()) as StayResponse & { error?: string };
        if (!response.ok) throw new Error(result.error || "The stay finder could not load.");
        liveComplete = true;
        if (id === request.current && !controller.signal.aborted) setData(result);
      })
      .catch((e) => {
        if (id === request.current)
          setError(
            e.name === "AbortError"
              ? "The stay finder took too long. Please try again."
              : e.message,
          );
      })
      .finally(() => {
        clearTimeout(timeout);
        if (id === request.current) setLoading(false);
      });
    return () => {
      ++request.current;
      controller.abort();
      clearTimeout(timeout);
    };
  }, [lat, lng, label, criteria, enabled, revision, kind]);
  const retry = useCallback(() => setRevision((v) => v + 1), []);
  // Do not paint the previous landmark’s pins while a new query is starting.
  const current =
    data?.search.lat === lat &&
    data.search.lng === lng &&
    data.search.radius === criteria.radius &&
    data.filters.kind === kind
      ? data
      : null;
  return { data: current, loading, error, criteria, setCriteria, retry };
}
