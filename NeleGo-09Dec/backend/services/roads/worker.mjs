import { parentPort } from "node:worker_threads";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { loadRoads } from "./engine.mjs";

let graph, atlas;
// Small, local cartographic background when raster tiles cannot be loaded.
// Filter in the worker and send only features for this viewport.
function background([south, west, north, east, z]) {
  atlas ??= JSON.parse(
    gunzipSync(readFileSync(new URL("../../data/atlas-background.json.gz", import.meta.url))),
  );
  const layers = { green: [], lake: [], river: [], street: [], road: [], major: [], labels: [] };
  const step = 360 / (256 * 2 ** z);
  for (const [s, w, n, e, type, path] of atlas.paths) {
    if (s > north || w > east || n < south || e < west || Math.max(n - s, e - w) < step * 1.3)
      continue;
    if ((type === "road" && z < 9) || (z >= 12 && (type === "road" || type === "major"))) continue;
    if (layers[type].length < 4500) layers[type].push(path);
  }
  for (const [lat, lng, name, kind] of atlas.labels) {
    if (lat < south || lat > north || lng < west || lng > east) continue;
    if ((z < 8 && kind !== "city") || (z < 11 && !["city", "town"].includes(kind))) continue;
    if (
      !layers.labels.some(
        ([a, b]) => Math.abs(a - lat) < step * 37 && Math.abs(b - lng) < step * 105,
      )
    )
      layers.labels.push([lat, lng, name, kind]);
    if (layers.labels.length >= 45) break;
  }
  if (z >= 12 && (north - south) * (east - west) < 1.3) {
    graph ??= loadRoads();
    const seen = new Set();
    graph.segments(south * 1e6, west * 1e6, north * 1e6, east * 1e6, (i) => {
      if (seen.has(i) || seen.size >= 28000) return;
      const speed = graph.speed[i] & 127;
      if (z === 12 && speed < 25) return;
      const a = graph.point(graph.to[2 * i]).reverse(),
        b = graph.point(graph.to[2 * i + 1]).reverse();
      if (
        Math.min(a[0], b[0]) > north ||
        Math.max(a[0], b[0]) < south ||
        Math.min(a[1], b[1]) > east ||
        Math.max(a[1], b[1]) < west
      )
        return;
      seen.add(i);
      layers[speed > 50 ? "major" : speed >= 32 ? "road" : "street"].push([a, b]);
    });
  }
  return layers;
}
parentPort.on("message", ({ id, type, args }) => {
  try {
    const result =
      type === "background" ? background(args) : (graph ??= loadRoads()).route(...args);
    parentPort.postMessage({ id, result });
  } catch (error) {
    console.warn("Local map data failed to load", error.message);
    parentPort.postMessage({ id, result: { status: "unavailable" } });
  }
});
