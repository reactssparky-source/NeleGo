import { matrixService } from "./route-matrix.mjs";
import { distanceKm } from "./stays/service.mjs";
const demo = "https://router.project-osrm.org";
const point = (p) =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every(Number.isFinite) &&
  Math.abs(p[0]) <= 180 &&
  Math.abs(p[1]) <= 90;
export function createRouting({ env = process.env, fetcher = fetch, clock = Date.now } = {}) {
  const base = (env.ROUTING_BASE_URL || "").replace(/\/+$/, "");
  if (base) {
    const u = new URL(base);
    if (!["https:", "http:"].includes(u.protocol) || u.username || u.password || u.hash || u.search)
      throw Error("Invalid ROUTING_BASE_URL");
  }
  const cache = new Map(),
    pending = new Map();
  let lastDemo = -Infinity;
  async function road(from, to) {
    const key = [from.id, ...from.coordinates, to.id, ...to.coordinates].join("|"),
      now = clock();
    const common = {
      from: from.id,
      to: to.id,
      mode: "driving",
      straightLineKm: distanceKm(from.coordinates, to.coordinates),
      distanceKm: null,
      durationMinutes: null,
      geometry: null,
      source: "OSRM / OpenStreetMap",
      liveTraffic: false,
      checkedAt: new Date(now).toISOString(),
    };
    if (cache.has(key) && now - cache.get(key).when < 3_600_000) return cache.get(key).result;
    if (pending.has(key)) return pending.get(key);
    if (!base) return { ...common, status: "unconfigured" };
    if (pending.size >= 6 || (base === demo && now - lastDemo < 1000))
      return { ...common, status: "busy" };
    if (base === demo) lastDemo = now;
    const job = (async () => {
      const coordinates = [from, to]
        .map((p) => [p.coordinates[1], p.coordinates[0]].join(","))
        .join(";");
      try {
        const res = await fetcher(
          base +
            "/route/v1/driving/" +
            coordinates +
            "?overview=simplified&geometries=geojson&steps=false",
          {
            signal: AbortSignal.timeout(8000),
            redirect: "error",
            headers: {
              Accept: "application/json",
              "User-Agent": "NeleGo/3.0 Karnataka travel guide",
            },
          },
        );
        if (!res.ok && res.status !== 400) return { ...common, status: "unavailable" };
        const payload = await res.json(),
          r = payload.routes?.[0];
        if (payload.code === "NoRoute" || payload.code === "NoSegment")
          return { ...common, status: "no_route" };
        if (
          payload.code !== "Ok" ||
          !r ||
          ![r.distance, r.duration].every((n) => Number.isFinite(n) && n >= 0) ||
          r.geometry?.type !== "LineString" ||
          !Array.isArray(r.geometry.coordinates) ||
          r.geometry.coordinates.length < 2 ||
          r.geometry.coordinates.length > 50000 ||
          !r.geometry.coordinates.every(point)
        )
          return { ...common, status: "unavailable" };
        const snap = (payload.waypoints || [])
          .map((p) => p.distance)
          .filter((n) => Number.isFinite(n) && n >= 0);
        const result = {
          ...common,
          status: "ok",
          distanceKm: r.distance / 1000,
          durationMinutes: r.duration / 60,
          geometry: r.geometry,
          snapMeters: snap,
        };
        if (cache.size >= 256) cache.delete(cache.keys().next().value);
        cache.set(key, { when: now, result });
        return result;
      } catch {
        return { ...common, status: "unavailable" };
      }
    })();
    pending.set(key, job);
    try {
      return await job;
    } finally {
      pending.delete(key);
    }
  }
  road.matrix = matrixService({
    base,
    fetcher,
    clock,
    slot: async () => {
      if (base !== demo) return true;
      const now = clock(),
        next = Math.max(now, lastDemo + 1000);
      if (next - now > 2000) return false;
      lastDemo = next;
      if (next > now) await new Promise((resolve) => setTimeout(resolve, next - now));
      return true;
    },
  });
  return road;
}
