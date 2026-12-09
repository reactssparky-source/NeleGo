import { t } from "../i18n";
export function withLeaflet(start: () => void, fail: () => void) {
  if ((window as any).L) {
    start();
    return () => {};
  }
  let script = document.querySelector<HTMLScriptElement>("script[data-nelego-map]");
  if (!script) {
    script = document.createElement("script");
    script.src = "/vendor/leaflet.js";
    script.dataset.nelegoMap = "true";
    document.body.appendChild(script);
  }
  const error = () => {
    script?.remove();
    fail();
  };
  script.addEventListener("load", start, { once: true });
  script.addEventListener("error", error, { once: true });
  return () => {
    script?.removeEventListener("load", start);
    script?.removeEventListener("error", error);
  };
}
// Use the interactive OSM layer normally. Fall back to the local extract only if
// the tile requests fail, without ever prefetching public raster tiles.
export function addBase(m: any, L: any) {
  m.attributionControl.setPosition("bottomleft");
  const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
  });
  let errors = 0,
    loaded = 0,
    disposed = false,
    local = false,
    request: AbortController | undefined,
    timer: number;
  const pane = m.createPane("localAtlas");
  pane.style.zIndex = "235";
  pane.style.pointerEvents = "none";
  const labels = m.createPane("atlasText");
  labels.style.zIndex = "270";
  labels.style.pointerEvents = "none";
  const group = L.layerGroup().addTo(m);
  const renderer = L.canvas({ pane: "localAtlas", padding: 0.15 });
  async function draw() {
    request?.abort();
    const c = (request = new AbortController()),
      b = m.getBounds().pad(0.1);
    const q = new URLSearchParams({
      s: b.getSouth().toFixed(5),
      w: b.getWest().toFixed(5),
      n: b.getNorth().toFixed(5),
      e: b.getEast().toFixed(5),
      z: String(Math.round(m.getZoom())),
    });
    try {
      const r = await fetch("/api/routes/background?" + q, { signal: c.signal });
      if (!r.ok) throw Error();
      const data = await r.json();
      if (disposed || c.signal.aborted) return;
      group.clearLayers();
      const common = { renderer, interactive: false, pane: "localAtlas" };
      for (const [k, color] of [
        ["green", "#cedfbd"],
        ["lake", "#a9d4dd"],
      ]) {
        if (data[k]?.length)
          L.polygon(
            data[k].map((p: any) => [p]),
            { ...common, stroke: false, fillColor: color, fillOpacity: 1, fillRule: "nonzero" },
          ).addTo(group);
      }
      const width = Math.max(0.75, Math.min(3.3, (m.getZoom() - 9) * 0.4));
      for (const [k, color, w] of [
        ["river", "#9ccfd9", 1.9],
        ["street", "#fffef8", width * 0.85],
        ["road", "#ffffff", width * 1.48],
        ["major", "#edc784", width * 2],
      ] as const) {
        if (data[k]?.length)
          L.polyline(data[k], { ...common, color, weight: w, smoothFactor: 0.65 }).addTo(group);
      }
      for (const [lat, lng, name, kind] of data.labels || []) {
        const el = document.createElement("span");
        el.textContent = name;
        L.marker([lat, lng], {
          interactive: false,
          pane: "atlasText",
          keyboard: false,
          icon: L.divIcon({ className: "atlas-label atlas-" + kind, html: el, iconSize: [0, 0] }),
        }).addTo(group);
      }
    } catch {
      if (!c.signal.aborted && !disposed) m.getContainer().classList.add("atlas-empty");
    }
  }
  function redraw() {
    clearTimeout(timer);
    timer = window.setTimeout(draw, 95);
  }
  function fallback() {
    if (disposed || local) return;
    local = true;
    tiles.remove();
    m.attributionControl.addAttribution(
      '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a> · ' +
        t("Local map", "ಸ್ಥಳೀಯ ನಕ್ಷೆ"),
    );
    m.getContainer().classList.add("local-atlas");
    m.on("moveend resize", redraw);
    redraw();
  }
  tiles.on("loading", () => {
    loaded = 0;
    errors = 0;
  });
  tiles.on("tileload", () => loaded++);
  tiles.on("tileerror", () => {
    if (++errors >= 3 && !loaded)
      window.setTimeout(() => {
        if (!loaded) fallback();
      }, 120);
  });
  tiles.addTo(m);
  return () => {
    disposed = true;
    request?.abort();
    clearTimeout(timer);
    m.off("moveend resize", redraw);
  };
}
