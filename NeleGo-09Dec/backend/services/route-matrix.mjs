// OSRM Table returns road metrics for many pairs in one request, in input order.
export function matrixService({ base, fetcher, clock, slot }) {
  const cache = new Map(),
    pending = new Map();
  return async (points) => {
    if (!base || points.length < 2 || points.length > 36) return null;
    const key = points.map((p) => [p.coordinates[1], p.coordinates[0]].join(",")).join(";"),
      now = clock();
    if (cache.has(key) && now - cache.get(key).time < 3600000) return cache.get(key).m;
    if (pending.has(key)) return pending.get(key);
    if (pending.size >= 3) return null;
    const job = (async () => {
      try {
        if (!(await slot())) return null;
        const r = await fetcher(
          base + "/table/v1/driving/" + key + "?annotations=distance,duration",
          {
            signal: AbortSignal.timeout(4500),
            redirect: "error",
            headers: {
              Accept: "application/json",
              "User-Agent": "NeleGo/3.0 Karnataka tourism planner",
            },
          },
        );
        if (!r.ok) return null;
        const b = await r.json();
        const valid = (a) =>
          Array.isArray(a) &&
          a.length === points.length &&
          a.every(
            (row) =>
              Array.isArray(row) &&
              row.length === points.length &&
              row.every((n) => n === null || (Number.isFinite(n) && n >= 0)),
          );
        if (b.code !== "Ok" || !valid(b.durations) || !valid(b.distances)) return null;
        const m = { durations: b.durations, distances: b.distances };
        if (cache.size >= 48) cache.delete(cache.keys().next().value);
        cache.set(key, { time: now, m });
        return m;
      } catch {
        return null;
      }
    })();
    pending.set(key, job);
    try {
      return await job;
    } finally {
      pending.delete(key);
    }
  };
}
