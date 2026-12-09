import { tr, t } from "../i18n";
import { useState, useEffect, useRef, useMemo, useId } from "react";
import {
  Car,
  ArrowUpDown,
  ExternalLink,
  MapPin,
  Search,
  X,
  LocateFixed,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import { googleDirections } from "../data/directions";
import type { Stay } from "./stays/types";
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
import RouteMap, { type Preview } from "./RouteMap";
import type { Destination } from "../types/destination";
type Option = RoutePoint & { category?: string; aliases?: string[]; km?: number };
const tidy = (s: string) => s.trim().normalize("NFKC").toLowerCase();
const distance = (n: number) =>
  n < 1
    ? Math.round(n * 1000) + " " + t("m", "ಮೀ")
    : n.toLocaleString("en-IN", { maximumFractionDigits: 1 }) + " " + tr("km");
function duration(n: number) {
  const mins = Math.max(1, Math.round(n)),
    h = Math.floor(mins / 60),
    m = mins % 60;
  return [h ? h + " " + t("hr", "ಗಂ") : "", m ? m + " " + t("min", "ನಿಮಿ") : ""]
    .filter(Boolean)
    .join(" ");
}
function PlaceBox({
  side,
  point,
  other,
  items,
  choose,
  picking,
  pick,
  clear,
}: {
  side: number;
  point?: RoutePoint;
  other?: RoutePoint;
  items: Option[];
  choose: (p: RoutePoint) => void;
  picking: boolean;
  pick: () => void;
  clear: () => void;
}) {
  const id = useId(),
    field = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(""),
    [open, setOpen] = useState(false),
    [index, setIndex] = useState(0);
  const [more, setMore] = useState<Option[]>([]),
    [waiting, setWaiting] = useState(false);
  const q = tidy(text),
    label = side ? tr("To") : tr("From");
  const anchor = other || point;
  useEffect(() => {
    setMore([]);
    setWaiting(false);
    setIndex(0);
    if (!open || q.length < 2) return;
    const c = new AbortController();
    setWaiting(true);
    const timer = setTimeout(async () => {
      try {
        const [lat, lng] = anchor?.coordinates || [14.8, 76.3];
        const r = await fetch(
          "/api/routes/search?" + new URLSearchParams({ q, lat: String(lat), lng: String(lng) }),
          { signal: c.signal },
        );
        if (r.ok) {
          const data = await r.json();
          if (!c.signal.aborted) setMore(data);
        }
      } catch {
      } finally {
        if (!c.signal.aborted) setWaiting(false);
      }
    }, 210);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [q, open, anchor]);
  const matches = useMemo(() => {
    const seen = new Set(other ? [pointKey(other)] : []);
    return [...items, ...more]
      .map((p) => {
        const names = [p.name, tr(p.name), ...(p.aliases || [])].map(tidy);
        const score = !q
          ? 0
          : names.includes(q)
            ? 0
            : names.some((s) => s.startsWith(q))
              ? 1
              : names.some((s) => s.includes(q)) || p.km !== undefined
                ? 2
                : 3;
        return { p, score, km: anchor ? kmBetween(p, anchor) : 0 };
      })
      .filter((m) => m.score < 3)
      .sort((a, b) => a.score - b.score || a.km - b.km)
      .filter(({ p }) => {
        const k = pointKey(p);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 12);
  }, [items, more, q, other, anchor]);
  function select(p: RoutePoint) {
    choose(p);
    setOpen(false);
    field.current?.blur();
  }
  useEffect(() => {
    if (open) {
      const el = document.getElementById(id + "-" + index),
        list = el?.parentElement;
      if (el && list) {
        if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
        if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight)
          list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
      }
    }
  }, [index, open, id]);
  return (
    <div className={"route-field" + (picking ? " active-target" : "")}>
      <span className={"point-key key-" + side}>{side ? "B" : "A"}</span>
      <div className="route-input">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          ref={field}
          type="text"
          maxLength={90}
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={id + "-choices"}
          aria-activedescendant={open && matches[index] ? id + "-" + index : undefined}
          placeholder={t("Search for a place", "ಸ್ಥಳವನ್ನು ಹುಡುಕಿ")}
          value={open ? text : point ? tr(point.name) : ""}
          onFocus={() => {
            setOpen(true);
            setText("");
            setIndex(0);
          }}
          onBlur={() => setOpen(false)}
          onChange={(e) => {
            setText(e.target.value);
            setIndex(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.currentTarget.blur();
              return;
            }
            if (!open || !matches.length) return;
            if (e.key === "ArrowUp" || e.key === "ArrowDown") {
              e.preventDefault();
              setIndex(
                (index + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length,
              );
            }
            if (e.key === "Enter" && matches[index] && !e.nativeEvent.isComposing) {
              e.preventDefault();
              select(matches[index].p);
            }
          }}
        />
      </div>
      {point && (
        <button
          className="field-clear"
          aria-label={t("Clear ", "ತೆರವುಗೊಳಿಸಿ ") + label}
          onClick={clear}
        >
          <X size={15} />
        </button>
      )}
      <button
        className="tap-pick"
        aria-label={t("Pick on map", "ನಕ್ಷೆಯಲ್ಲಿ ಆರಿಸಿ") + " " + (side ? "B" : "A")}
        title={t("Pick on map", "ನಕ್ಷೆಯಲ್ಲಿ ಆರಿಸಿ")}
        aria-pressed={picking}
        onClick={pick}
      >
        <MapPin size={18} />
      </button>
      {open && (
        <div className="route-options" id={id + "-choices"} role="listbox" aria-label={label}>
          <small>
            {!q
              ? t("Places near this pin", "ಈ ಗುರುತಿನ ಹತ್ತಿರದ ಸ್ಥಳಗಳು")
              : waiting
                ? t("Searching…", "ಹುಡುಕಲಾಗುತ್ತಿದೆ…")
                : matches.length
                  ? t("Choose a place", "ಸ್ಥಳವನ್ನು ಆರಿಸಿ")
                  : t("No match. Try the map pin.", "ಸ್ಥಳ ಸಿಗಲಿಲ್ಲ. ನಕ್ಷೆಯಲ್ಲಿ ಆರಿಸಿ.")}
          </small>
          {matches.map(({ p, km }, i) => (
            <button
              key={pointKey(p)}
              id={id + "-" + i}
              role="option"
              tabIndex={-1}
              aria-selected={index === i}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => select(p)}
            >
              <Search size={14} />
              <span>
                {tr(p.name)}
                <small>
                  {tr(p.category?.replaceAll("-", " ") || "Place")}
                  {anchor ? " · " + distance(km) + " " + t("away", "ದೂರ") : ""}
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function RoutePlanner({
  sites,
  stays,
  places,
  choice,
  onServices,
}: {
  sites: MapSite[];
  stays: Stay[];
  places: Destination[];
  choice: RouteChoice;
  onServices: (p: RoutePoint) => void;
}) {
  const [points, setPoints] = useState<(RoutePoint | undefined)[]>([choice.start, choice.end]);
  const [from, to] = points;
  const [pick, setPick] = useState<number | null>(choice.end ? null : 1),
    [road, setRoad] = useState<Preview | null>(null),
    [retry, setRetry] = useState(0);
  const [gps, setGps] = useState(""),
    attempt = useRef(0);
  const items = useMemo<Option[]>(
    () => [
      ...sites.map((s) => ({ ...s, category: s.guide.district })),
      ...places.map((p) => ({ ...p, category: p.district, aliases: [p.kannada, ...p.aliases] })),
      ...places.flatMap((p) => p.nearby.map((n) => ({ ...n, category: p.district }))),
      ...stays.map((s) => ({ ...s, category: s.kind })),
    ],
    [sites, stays, places],
  );
  function update(next: (RoutePoint | undefined)[], active: number | null) {
    attempt.current++;
    setGps("");
    setRoad(null);
    setPoints(next);
    setPick(active);
  }
  function place(side: number, p: RoutePoint | undefined) {
    const next = [...points];
    next[side] = p;
    update(next, !p ? side : !next[1 - side] ? 1 - side : null);
  }
  useEffect(() => {
    update([choice.start, choice.end], choice.end ? null : 1);
    return () => {
      attempt.current++;
    };
  }, [choice]);
  useEffect(() => {
    if (!from || !to) return;
    if (pointKey(from) === pointKey(to)) {
      setRoad({ status: "same_point" });
      return;
    }
    const c = new AbortController();
    const q = new URLSearchParams({
      preview: "1",
      fromLat: String(from.coordinates[0]),
      fromLng: String(from.coordinates[1]),
      toLat: String(to.coordinates[0]),
      toLng: String(to.coordinates[1]),
    });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/routes?" + q, { signal: c.signal });
        const data = await res.json();
        if (!c.signal.aborted) setRoad(res.ok ? data : { status: "error" });
      } catch {
        if (!c.signal.aborted) setRoad({ status: "error" });
      }
    }, 135);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [from, to, retry]);
  function here() {
    const token = ++attempt.current;
    const fail = () => {
      if (attempt.current === token)
        setGps(
          t("Choose a starting point on the map instead.", "ನಕ್ಷೆಯಲ್ಲಿ ಆರಂಭದ ಸ್ಥಳವನ್ನು ಆರಿಸಿ."),
        );
    };
    if (!navigator.geolocation) return fail();
    setGps(t("Locating you…", "ನಿಮ್ಮ ಸ್ಥಳ ಹುಡುಕಲಾಗುತ್ತಿದೆ…"));
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        if (token !== attempt.current) return;
        if (latitude < 11.4 || latitude > 18.6 || longitude < 74 || longitude > 78.7) return fail();
        place(0, { name: t("My location", "ನನ್ನ ಸ್ಥಳ"), coordinates: [latitude, longitude] });
      },
      fail,
      { timeout: 10000, maximumAge: 30000 },
    );
  }
  const same = from && to && pointKey(from) === pointKey(to);
  return (
    <>
      <div className="journey-board">
        <aside className="route-panel">
          <div className="route-head">
            <span className="eyebrow">
              <Car size={16} />
              {t("DRIVING ROUTE", "ವಾಹನ ಮಾರ್ಗ")}
            </span>
            <button onClick={() => update([undefined, undefined], 0)}>
              {t("Clear", "ತೆರವುಗೊಳಿಸಿ")}
            </button>
          </div>
          <h3>{t("Plan your drive", "ಪ್ರಯಾಣದ ಯೋಜನೆ")}</h3>
          <div className="route-fields">
            {[0, 1].map((i) => (
              <PlaceBox
                key={i}
                side={i}
                point={points[i]}
                other={points[1 - i]}
                items={items}
                picking={pick === i}
                choose={(p) => place(i, p)}
                clear={() => place(i, undefined)}
                pick={() => setPick(pick === i ? null : i)}
              />
            ))}
            <button
              type="button"
              className="switch-route"
              aria-label={tr("Reverse route")}
              title={tr("Reverse route")}
              disabled={!from && !to}
              onClick={() => update([to, from], !to ? 0 : !from ? 1 : null)}
            >
              <ArrowUpDown size={17} />
            </button>
          </div>
          <button className="drive-gps" onClick={here}>
            <LocateFixed size={16} />
            {t("Use my location", "ನನ್ನ ಸ್ಥಳ ಬಳಸಿ")}
          </button>
          {gps && <small role="status">{gps}</small>}
          <div className="drive-info" aria-live="polite">
            {from && to ? (
              !road ? (
                <p className="drive-busy">
                  <LoaderCircle size={17} />
                  {t("Tracing the roads…", "ಮಾರ್ಗ ಹುಡುಕಲಾಗುತ್ತಿದೆ…")}
                </p>
              ) : road.status === "ok" ? (
                <>
                  <div className="drive-stats">
                    <strong>{duration(road.durationMinutes!)}</strong>
                    <span>{distance(road.distanceKm!)}</span>
                  </div>
                  <p>
                    {t(
                      "Estimated drive without traffic. Check access before leaving.",
                      "ಸಂಚಾರ ದಟ್ಟಣೆ ಇಲ್ಲದ ಅಂದಾಜು ಸಮಯ. ಹೊರಡುವ ಮೊದಲು ರಸ್ತೆ ಪ್ರವೇಶ ಪರಿಶೀಲಿಸಿ.",
                    )}
                  </p>
                  {road.snapMeters?.map(
                    (n, i) =>
                      n >= 50 && (
                        <p className="road-gap" key={i}>
                          {i ? "B" : "A"} · {distance(n / 1000)}{" "}
                          {t("from the road, measured directly.", "ರಸ್ತೆಯಿಂದ ನೇರ ಅಂತರ.")}
                        </p>
                      ),
                  )}
                </>
              ) : same ? (
                <p>{t("Choose a different end point.", "ಬೇರೊಂದು ಅಂತಿಮ ಸ್ಥಳ ಆರಿಸಿ.")}</p>
              ) : road.status === "same_access" ? (
                <p>
                  {t(
                    "Both pins share a road access point.",
                    "ಎರಡೂ ಸ್ಥಳಗಳು ಒಂದೇ ರಸ್ತೆ ಪ್ರವೇಶವನ್ನು ಹೊಂದಿವೆ.",
                  )}
                </p>
              ) : (
                <p>
                  {t(
                    "Check this journey in Google Maps, or move a pin closer to a road.",
                    "ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್‌ನಲ್ಲಿ ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಗುರುತನ್ನು ರಸ್ತೆಯ ಹತ್ತಿರ ಇರಿಸಿ.",
                  )}{" "}
                  <button
                    onClick={() => {
                      setRoad(null);
                      setRetry((x) => x + 1);
                    }}
                  >
                    {t("Retry", "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ")}
                  </button>
                </p>
              )
            ) : (
              <p>
                {t(
                  "Search for a site, stay or shop. You can also tap the map or drag a pin.",
                  "ಸ್ಥಳ, ವಸತಿ ಅಥವಾ ಅಂಗಡಿಯನ್ನು ಹುಡುಕಿ. ನಕ್ಷೆಯನ್ನು ಒತ್ತಿ ಅಥವಾ ಗುರುತನ್ನು ಎಳೆಯಿರಿ.",
                )}
              </p>
            )}
          </div>
          {from && to && !same && (
            <div className="drive-go">
              <div className="journey-ink handwritten">
                {tr("Your little adventure starts here")}
                <svg viewBox="0 0 76 36" aria-hidden="true">
                  <path
                    d="M3 7 C18 3 36 9 32 20 C28 30 16 19 27 15 C40 10 49 31 72 18 M60 15 L72 18 L65 28"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <a
                className="google-go"
                target="_blank"
                rel="noopener noreferrer"
                href={googleDirections(from.coordinates, to.coordinates)}
              >
                {tr("Open directions in Google Maps")} <ExternalLink size={16} />
              </a>
            </div>
          )}
        </aside>
        <RouteMap points={points} place={place} road={road} pick={pick} />
      </div>
      <div className="route-services">
        <span>{points.some(Boolean) && t("Find nearby services", "ಹತ್ತಿರದ ಸೇವೆಗಳು")}</span>
        {points.map(
          (p, i) =>
            p && (
              <button key={i} onClick={() => onServices(p)}>
                <b>{i ? "B" : "A"}</b>
                <span>{tr(p.name)}</span>
                <ArrowRight size={14} />
              </button>
            ),
        )}
      </div>
    </>
  );
}
