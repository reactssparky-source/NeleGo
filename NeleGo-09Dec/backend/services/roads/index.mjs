import { Worker } from "node:worker_threads";
// One lazy, bounded worker per server process. An idle preview must not keep
// the server alive or hold the graph in memory indefinitely.
const active = new Map(),
  cache = new Map();
let worker,
  sequence = 0,
  idle;
function stop(w) {
  if (worker !== w) return;
  worker = undefined;
  for (const job of active.values()) job.finish({ status: "unavailable" });
  active.clear();
  void w.terminate();
}
function open() {
  const w = new Worker(new URL("./worker.mjs", import.meta.url));
  w.on("message", ({ id, result }) => {
    const job = active.get(id);
    if (!job) return;
    active.delete(id);
    job.finish(result);
    if (!active.size) {
      w.unref();
      idle = setTimeout(() => stop(w), 300000);
      idle.unref();
    }
  });
  w.on("error", () => stop(w));
  w.on("exit", () => stop(w));
  return w;
}
export function localMap(type, ...args) {
  const key = type + JSON.stringify(args);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  for (const job of active.values()) if (job.key === key) return job.promise;
  if (active.size >= 6) return Promise.resolve({ status: "busy" });
  clearTimeout(idle);
  const w = (worker ??= open()),
    id = ++sequence;
  w.ref();
  let resolve;
  const promise = new Promise((fn) => {
    resolve = fn;
  });
  const timeout = setTimeout(() => stop(w), 30000);
  active.set(id, {
    key,
    promise,
    finish(result) {
      clearTimeout(timeout);
      if (type === "route" && result.status === "ok") {
        if (cache.size >= 64) cache.delete(cache.keys().next().value);
        cache.set(key, result);
      }
      resolve(result);
    },
  });
  w.postMessage({ type, id, args });
  return promise;
}
