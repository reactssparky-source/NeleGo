/** Nearby stays: OSM discovery plus independently licensed partner offers.
 * No website scraping, invented prices, or cached room availability.
 */
import { searchBooking } from "./providers/booking.mjs";
import { searchPartnerFeed } from "./providers/partner-feed.mjs";

export const PROVIDERS = [
  { id: "booking", name: "Booking.com", domain: "booking.com", home: "https://www.booking.com/" },
  {
    id: "makemytrip",
    name: "MakeMyTrip",
    domain: "makemytrip.com",
    home: "https://www.makemytrip.com/hotels/",
  },
  { id: "airbnb", name: "Airbnb", domain: "airbnb.com", home: "https://www.airbnb.com/" },
  {
    id: "goibibo",
    name: "Goibibo",
    domain: "goibibo.com",
    home: "https://www.goibibo.com/hotels/",
  },
];
const mapCache = new Map();
const inFlight = new Map();
const TEN_MINUTES = 600_000;

export class SearchError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function validCoordinates(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= 11.4 &&
    lat <= 18.6 &&
    lng >= 74 &&
    lng <= 78.7
  );
}
export function readSearch(params, now = new Date()) {
  const lat = Number(params.get("lat")),
    lng = Number(params.get("lng"));
  if (!params.get("lat") || !params.get("lng") || !validCoordinates(lat, lng))
    throw new SearchError("Choose a location in or near Karnataka.");
  const radius = Number(params.get("radius") || 10);
  if (![5, 10, 20, 50].includes(radius))
    throw new SearchError("Choose a 5, 10, 20 or 50 km search area.");
  const checkin = params.get("checkin"),
    checkout = params.get("checkout");
  const date = (v) =>
    /^\d{4}-\d{2}-\d{2}$/.test(v || "") &&
    !Number.isNaN(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  if (!date(checkin) || !date(checkout))
    throw new SearchError("Choose valid check-in and check-out dates.");
  const today = new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  const nights = (Date.parse(checkout) - Date.parse(checkin)) / 86_400_000;
  if (
    checkin < today ||
    nights < 1 ||
    nights > 30 ||
    Date.parse(checkin) - Date.parse(today) > 365 * 86_400_000
  )
    throw new SearchError("Choose a stay of 1–30 nights within the next year.");
  const adults = Number(params.get("adults") || 2),
    rooms = Number(params.get("rooms") || 1);
  if (
    !Number.isInteger(adults) ||
    adults < 1 ||
    adults > 8 ||
    !Number.isInteger(rooms) ||
    rooms < 1 ||
    rooms > 4 ||
    rooms > adults
  )
    throw new SearchError("Choose 1–8 adults and 1–4 rooms, with at least one adult per room.");
  return {
    lat,
    lng,
    radius,
    checkin,
    checkout,
    nights,
    adults,
    rooms,
    currency: "INR",
    label: (params.get("label") || "Selected map point").replace(/[\x00-\x1f]/g, "").slice(0, 100),
  };
}
export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const dlat = (b[0] - a[0]) * rad,
    dlng = (b[1] - a[1]) * rad;
  const h =
    Math.sin(dlat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dlng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
export function safeWebsite(value, domain) {
  try {
    const u = new URL(value);
    if (!["https:", "http:"].includes(u.protocol) || u.username || u.password) return null;
    if (domain && u.hostname !== domain && !u.hostname.endsWith("." + domain)) return null;
    return u.href;
  } catch {
    return null;
  }
}
const text = (v, max = 180) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function osmProperty(element, search) {
  const tags = element.tags || {},
    name = text(tags["name:en"] || tags.name);
  const lat = element.lat ?? element.center?.lat,
    lng = element.lon ?? element.center?.lon;
  if (
    !name ||
    !validCoordinates(lat, lng) ||
    tags.disused === "yes" ||
    tags.abandoned === "yes" ||
    ["no", "private"].includes(tags.access) ||
    ["school", "college", "university", "hospital", "cafe", "fast_food"].includes(tags.amenity) ||
    (tags.amenity === "restaurant" && !tags.rooms && !tags.beds && !tags.stars) ||
    /\b(?:college|school|university|student[s]?|welfare|boys|girls|staff quarters|engineering|inspection bungalow|pwd|government guest house|govt|hospital|orphanage|ashram|ashrama|dharamshala|dharmashala|mess|department|residential block|police|railway retiring|canteen|under construction|permanently closed)\b/i.test(
      name,
    ) ||
    (/\b(?:tiffin|cafe|restaurant|dhaba|khanavali|upahara|upahar|upachar|bakery|canteen|sweets|darshini|veg|military hotel|udupi hotel|udupi park|fast food|juice centre|mess|dosa|biryani|biryani house|food court)\b/i.test(
      name,
    ) &&
      !/\b(?:rooms?|stay|lodging|lodge|residency|resorts?|cottages?|guesthouse|inn|homestay|hotel rooms)\b/i.test(
        name,
      ) &&
      !tags.rooms &&
      !tags.beds) ||
    /\b(?:officers|staff guest|circuit house|railway guest|police|quarters|officers guest house|central government|government hostel|bcm hostel|govt|pwd guest house)\b/i.test(
      name,
    ) ||
    (tags.tourism === "hostel" &&
      !/backpack|zostel|hosteller|gostops|traveller|traveler|wanderer|paying guest|\bpg\b/i.test(
        name,
      )) ||
    (tags.tourism === "apartment" &&
      !/serviced?|home ?stay|guest house|holiday|paying guest|\bpg\b/i.test(name))
  )
    return null;
  const distance = distanceKm([search.lat, search.lng], [lat, lng]);
  if (distance > search.radius) return null;
  const isPg = /\bpg\b|paying\s+guests?/i.test(name);
  const isHome =
    /home\s?stay/i.test(name) || tags.guest_house === "homestay" || tags.tourism === "homestay";
  const kind = isPg
    ? "pg"
    : isHome
      ? "homestay"
      : tags.tourism === "resort" || /\bresort\b/i.test(name)
        ? "resort"
        : ["hotel", "motel"].includes(tags.tourism)
          ? "hotel"
          : ["hostel", "guest_house", "apartment"].includes(tags.tourism)
            ? "rooms"
            : "other";
  if (kind === "other") return null;
  const osmId = `${element.type}/${element.id}`;
  return {
    id: `osm:${osmId}`,
    osmId,
    name,
    kind,
    coordinates: [lat, lng],
    distanceKm: distance,
    address: [tags["addr:street"], tags["addr:suburb"], tags["addr:city"]]
      .filter(Boolean)
      .map((x) => text(x, 80))
      .join(", "),
    website: safeWebsite(tags.website || tags["contact:website"]),
    facilities: [
      ["internet_access", "Wi-Fi"],
      ["swimming_pool", "Swimming pool"],
      ["wheelchair", "Wheelchair access"],
      ["parking", "Parking"],
    ]
      .filter(([k]) => ["yes", "wlan"].includes(tags[k]))
      .map(([, label]) => label),
    phone: text(tags["contact:phone"] || tags.phone, 55) || null,
    source: "OpenStreetMap",
    sourceUrl: `https://www.openstreetmap.org/${osmId}`,
    bookingId: /^\d+$/.test(tags["ref:bookingcom"] || "") ? Number(tags["ref:bookingcom"]) : null,
    offers: [],
  };
}
async function fetchOsm(search, fetcher, now) {
  // Cache only the public map catalogue. Prices and availability are never cached.
  const key = `${search.lat.toFixed(4)},${search.lng.toFixed(4)},${search.radius}`;
  const cached = mapCache.get(key);
  if (cached && now - cached.time < TEN_MINUTES) return { ...cached.value, cached: true };
  if (inFlight.has(key)) return inFlight.get(key);
  if (inFlight.size >= 4)
    throw new SearchError("The stay finder is busy. Please try again in a moment.", 429);
  const job = (async () => {
    const area = `(around:${search.radius * 1000},${search.lat},${search.lng})`;
    const query = `[out:json][timeout:10];(nwr["tourism"~"^(hotel|guest_house|hostel|apartment|motel|homestay|resort)$"]${area};nwr["name"~"[Pp]aying [Gg]uest|(^|[[:space:]])[Pp][Gg]([[:space:]]|$)"]["amenity"!~"restaurant|cafe|school|hospital"]${area};);out center tags;`;
    for (const endpoint of [
      "https://overpass-api.de/api/interpreter",
      "https://overpass.private.coffee/api/interpreter",
    ]) {
      try {
        const response = await fetcher(`${endpoint}?${new URLSearchParams({ data: query })}`, {
          headers: {
            Accept: "application/json",
            "User-Agent": "NeleGo/1.1 (https://nelego-karnataka.aceticorchid1.chatgpt.site)",
          },
          signal: AbortSignal.timeout(13_000),
          redirect: "error",
        });
        if (!response.ok) throw new Error(`Map service returned HTTP ${response.status}`);
        const raw = await response.text();
        if (raw.length > 5_000_000) throw new Error("Search area is too busy");
        const data = JSON.parse(raw);
        if (!Array.isArray(data.elements) || data.remark)
          throw new Error("Incomplete map response");
        const properties = data.elements
          .map((e) => osmProperty(e, search))
          .filter(Boolean)
          .sort((a, b) => a.distanceKm - b.distanceKm);
        // OSM can contain a node and an outline for the same property.
        const unique = properties
          .filter(
            (p, i, all) =>
              !all
                .slice(0, i)
                .some(
                  (a) =>
                    normalName(a.name) === normalName(p.name) &&
                    distanceKm(a.coordinates, p.coordinates) < 0.08,
                ),
          )
          .slice(0, 400);
        const value = {
          properties: unique,
          collectedAt: new Date(now).toISOString(),
          stale: false,
        };
        if (mapCache.size >= 80) mapCache.delete(mapCache.keys().next().value);
        mapCache.set(key, { time: now, value });
        return value;
      } catch (error) {
        console.warn(
          "NeleGo accommodation lookup:",
          error instanceof Error ? error.message : "Map service unavailable",
        );
      }
    }
    if (cached && now - cached.time < 86_400_000) return { ...cached.value, stale: true };
    throw new SearchError(
      "The accommodation map service is taking a break. Try again, or search a booking website below.",
      503,
    );
  })();
  inFlight.set(key, job);
  try {
    return await job;
  } finally {
    inFlight.delete(key);
  }
}
export function normalName(name) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0c80-\u0cff]/g, "")
    .replace(/gueshouse$/, "guesthouse");
}
export function mergeProperties(mapProperties, partnerProperties, search) {
  const properties = mapProperties.map((p) => ({ ...p, offers: [] }));
  for (const incoming of partnerProperties) {
    const byId =
      incoming.osmId &&
      properties.find(
        (p) =>
          p.osmId === incoming.osmId &&
          (incoming.source === "OpenStreetMap" ||
            distanceKm(p.coordinates, incoming.coordinates) < 0.3),
      );
    const matches = byId
      ? [byId]
      : properties.filter(
          (p) =>
            normalName(p.name).length >= 6 &&
            normalName(p.name) === normalName(incoming.name) &&
            distanceKm(p.coordinates, incoming.coordinates) < 0.15,
        );
    // Ambiguous properties stay separate; similar names alone are never a match.
    if (matches.length === 1) {
      const target = matches[0];
      if (byId && target.snapshotDate && incoming.source === "OpenStreetMap") {
        // Prefer current map details, keeping the same stable identity.
        Object.assign(target, incoming, { offers: target.offers });
        delete target.snapshotDate;
      }
      target.website ||= incoming.website;
      target.phone ||= incoming.phone;
      target.bookingId ||= incoming.bookingId;
      target.facilities = [
        ...new Set([...(target.facilities || []), ...(incoming.facilities || [])]),
      ];
      for (const offer of incoming.offers)
        if (!target.offers.some((o) => o.provider === offer.provider)) target.offers.push(offer);
    } else
      properties.push({
        ...incoming,
        distanceKm: distanceKm([search.lat, search.lng], incoming.coordinates),
      });
  }
  return properties
    .filter(
      (p) =>
        p.distanceKm <= search.radius &&
        (!search.kind || search.kind === "all" || p.kind === search.kind),
    )
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 80);
}
export async function findStays(
  search,
  { env = {}, fetcher = fetch, now = Date.now(), directory = [], catalogOnly = false } = {},
) {
  const [mapResult, feedResult] = await Promise.allSettled([
    catalogOnly ? null : fetchOsm(search, fetcher, now),
    catalogOnly ? { properties: [], providers: [] } : searchPartnerFeed(search, env, fetcher, now),
  ]);
  const osm = mapResult.status === "fulfilled" ? mapResult.value : null;
  const feed =
    feedResult.status === "fulfilled"
      ? feedResult.value
      : { properties: [], providers: [], error: true };
  const base = mergeProperties(directory, osm?.properties || [], search);
  const booking = catalogOnly
    ? { status: "not_connected", properties: [] }
    : await searchBooking(search, base, env, fetcher, now);
  const providers = PROVIDERS.map((provider) => {
    const fromFeed = feed.providers?.find((p) => p.id === provider.id);
    const status =
      provider.id === "booking" && booking.status !== "not_connected"
        ? booking.status
        : fromFeed?.status || (feed.error ? "error" : "not_connected");
    return { ...provider, status };
  });
  return {
    search,
    properties: mergeProperties(base, [...(feed.properties || []), ...booking.properties], search),
    providers,
    map: {
      status: catalogOnly ? "not_requested" : osm ? (osm.stale ? "stale" : "ok") : "error",
      collectedAt: osm?.collectedAt || null,
      snapshotDate: directory.find((p) => p.snapshotDate)?.snapshotDate || null,
      attribution: "© OpenStreetMap contributors",
      url: "https://www.openstreetmap.org/copyright",
    },
    checkedAt: new Date(now).toISOString(),
    warnings: [
      !catalogOnly &&
        !osm &&
        (directory.length
          ? "Live map updates are unavailable. Showing saved listings and any partner results."
          : "Live map updates are unavailable. Check the booking websites below."),
      osm?.stale && "Showing previously collected map listings. Retry to update them.",
      (feed.error || booking.status === "error") &&
        "One of the price providers could not respond. Other results are still available.",
    ].filter(Boolean),
  };
}
