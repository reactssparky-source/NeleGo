import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

// Coordinates are stored in millionths of a degree. Adjacent arcs share an edge ID.
// The odd arc is its reverse, including for backwards search on one-way roads.
const cell = 20000,
  gridWidth = 10000,
  metre = 0.111195,
  rad = Math.PI / 180e6;
function decode() {
  const buf = gunzipSync(
    readFileSync(new URL("../../data/karnataka-roads.ng.gz", import.meta.url)),
  );
  if (buf.toString("ascii", 0, 4) !== "NG02") throw Error("Unsupported road file");
  let pos = 4;
  const read = () => {
    let v = 0,
      s = 0,
      c;
    do {
      c = buf[pos++];
      v |= (c & 127) << s;
      s += 7;
    } while (c & 128);
    return v >>> 0;
  };
  const signed = () => {
    const v = read();
    return (v >>> 1) ^ -(v & 1);
  };
  const n = read(),
    m = read(),
    y = new Int32Array(n),
    x = new Int32Array(n),
    head = new Int32Array(n).fill(-1),
    to = new Int32Array(m * 2),
    next = new Int32Array(m * 2),
    speed = new Uint8Array(m),
    length = new Float32Array(m);
  function link(e, a, b) {
    to[e] = b;
    next[e] = head[a];
    head[a] = e;
  }
  let a = 0,
    b = 0,
    k = 0;
  for (let i = 0; i < n; i++) {
    y[i] = a += signed();
    x[i] = b += signed();
    for (let r = read(); r > 0; r--) {
      const j = i + signed();
      speed[k] = buf[pos++];
      link(k * 2, i, j);
      link(k * 2 + 1, j, i);
      k++;
    }
  }
  if (k !== m || pos !== buf.length) throw Error("Incomplete road file");
  const cells = new Map();
  for (let i = 0; i < m; i++) {
    const u = to[2 * i],
      v = to[2 * i + 1];
    length[i] =
      metre * Math.hypot(y[u] - y[v], (x[u] - x[v]) * Math.cos(((y[u] + y[v]) * rad) / 2));
    const top = Math.floor(Math.max(y[u], y[v]) / cell),
      right = Math.floor(Math.max(x[u], x[v]) / cell);
    for (let j = Math.floor(Math.min(y[u], y[v]) / cell); j <= top; j++) {
      for (let h = Math.floor(Math.min(x[u], x[v]) / cell); h <= right; h++) {
        const id = j * gridWidth + h;
        const bucket = cells.get(id);
        if (bucket) bucket.push(i);
        else cells.set(id, [i]);
      }
    }
  }
  return { n, m, y, x, head, to, next, speed, length, cells };
}

// A small binary heap. Skip obsolete entries when a cheaper path has won.
class Frontier {
  constructor(n) {
    this.cost = new Float64Array(n).fill(Infinity);
    this.prev = new Int32Array(n);
    this.clear();
  }
  clear() {
    this.cost.fill(Infinity);
    this.ids = [];
    this.keys = [];
  }
  push(id, key, prev) {
    if (key >= this.cost[id]) return;
    this.cost[id] = key;
    this.prev[id] = prev;
    let i = this.ids.length;
    while (i) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= key) break;
      this.keys[i] = this.keys[p];
      this.ids[i] = this.ids[p];
      i = p;
    }
    this.keys[i] = key;
    this.ids[i] = id;
  }
  pop() {
    const { keys, ids } = this,
      u = ids[0],
      last = ids.pop(),
      key = keys.pop();
    if (ids.length) {
      let i = 0;
      while (2 * i + 1 < ids.length) {
        let j = 2 * i + 1;
        if (j + 1 < ids.length && keys[j + 1] < keys[j]) j++;
        if (keys[j] >= key) break;
        ids[i] = ids[j];
        keys[i] = keys[j];
        i = j;
      }
      ids[i] = last;
      keys[i] = key;
    }
    return u;
  }
}
export function loadRoads() {
  const { n, m, y, x, head, to, next, speed, length, cells } = decode();
  const q = [new Frontier(n), new Frontier(n)];
  const point = (i) => [x[i] / 1e6, y[i] / 1e6];
  function segments(s, w, n, e, visit) {
    for (let j = Math.floor(s / cell); j <= Math.floor(n / cell); j++)
      for (let h = Math.floor(w / cell); h <= Math.floor(e / cell); h++) {
        const group = cells.get(j * gridWidth + h);
        if (group) for (const i of group) visit(i);
      }
  }
  function snap([lat, lng]) {
    const py = lat * 1e6,
      px = lng * 1e6,
      scale = Math.cos(py * rad);
    let best = null,
      dist = Infinity;
    for (const r of [2000, 18000, 80000]) {
      segments(py - r, px - r, py + r, px + r, (i) => {
        const a = to[2 * i + 1],
          b = to[2 * i],
          dx = (x[b] - x[a]) * scale,
          dy = y[b] - y[a],
          sx = (px - x[a]) * scale,
          sy = py - y[a];
        const t = Math.max(0, Math.min(1, (sx * dx + sy * dy) / (dx * dx + dy * dy || 1)));
        const d = (sx - dx * t) ** 2 + (sy - dy * t) ** 2;
        if (d >= dist) return;
        dist = d;
        best = {
          a,
          b,
          t,
          i,
          gap: Math.sqrt(d) * metre,
          xy: [(x[a] + t * (x[b] - x[a])) / 1e6, (y[a] + t * dy) / 1e6],
        };
      });
      if (best && best.gap < r * metre * scale) break;
    }
    return best?.gap <= 7400 ? best : null;
  }
  const seconds = (i) => (length[i] * 3.6) / (speed[i] & 127);
  function route(start, end) {
    const from = snap(start),
      dest = snap(end);
    const meta = {
      source: "NeleGo · OpenStreetMap",
      liveTraffic: false,
      mode: "driving",
      geometry: null,
    };
    if (!from || !dest) return { ...meta, status: "no_route" };
    meta.snapMeters = [from.gap, dest.gap];
    const line = [from.xy];
    let best = Infinity,
      meet = -1;
    if (from.i === dest.i && (!(speed[from.i] & 128) || from.t <= dest.t)) {
      best = Math.abs(from.t - dest.t) * seconds(from.i);
    } else {
      for (const side of [0, 1]) {
        const { a, b, i, t } = side ? dest : from;
        const h = q[side],
          sec = seconds(i);
        h.clear();
        if (side || !(speed[i] & 128) || t === 0) h.push(a, t * sec, -1);
        if (!side || !(speed[i] & 128) || t === 1) h.push(b, (1 - t) * sec, -1);
      }
      // Bidirectional Dijkstra with partial first and last edges.
      while (q[0].ids.length && q[1].ids.length) {
        const left = q[0].keys[0],
          right = q[1].keys[0];
        if (left + right >= best) break;
        const side = left <= right ? 0 : 1,
          h = q[side],
          other = q[1 - side],
          d = h.keys[0],
          u = h.pop();
        if (d !== h.cost[u]) continue;
        if (d + other.cost[u] < best) {
          best = d + other.cost[u];
          meet = u;
        }
        for (let e = head[u]; e !== -1; e = next[e]) {
          const s = e >> 1;
          if (speed[s] & 128 && (e & 1) !== side) continue;
          const v = to[e],
            c = d + seconds(s);
          if (c < h.cost[v]) {
            h.push(v, c, u);
            if (c + other.cost[v] < best) {
              best = c + other.cost[v];
              meet = v;
            }
          }
        }
      }
      if (meet === -1) return { ...meta, status: "no_route" };
      const path = [];
      for (let v = meet; v !== -1; v = q[0].prev[v]) path.push(point(v));
      path.reverse();
      for (const p of path) line.push(p);
      for (let v = q[1].prev[meet]; v !== -1; v = q[1].prev[v]) line.push(point(v));
    }
    line.push(dest.xy);
    let metres = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = line[i - 1],
        [c, d] = line[i];
      metres += 111195 * Math.hypot((a - c) * Math.cos(((b + d) * Math.PI) / 360), b - d);
    }
    if (metres < 2) return { ...meta, status: "same_access" };
    return {
      ...meta,
      status: "ok",
      geometry: { type: "LineString", coordinates: line },
      distanceKm: metres / 1000,
      durationMinutes: best / 60,
    };
  }
  return { n, m, snap, route, point, segments, to, speed };
}
