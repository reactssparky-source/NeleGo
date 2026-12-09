/** Bridge for a licensed multi-provider feed. See docs/STAYS_API.md for the contract.
 * Fixed server configuration only; visitors cannot supply an arbitrary upstream URL.
 */
import { PROVIDERS, validCoordinates, safeWebsite } from "../service.mjs";

export async function searchPartnerFeed(search, env, fetcher, now) {
  if (!env.STAYS_FEED_URL || env.STAYS_FEED_APPROVED !== "true")
    return { properties: [], providers: [] };
  const endpoint = new URL(env.STAYS_FEED_URL);
  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password ||
    /^(localhost|127\.|0\.|169\.254\.|10\.|192\.168\.|\[)/.test(endpoint.hostname)
  )
    throw new Error("Invalid partner feed configuration");
  const response = await fetcher(endpoint.href, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(env.STAYS_FEED_TOKEN ? { Authorization: `Bearer ${env.STAYS_FEED_TOKEN}` } : {}),
    },
    body: JSON.stringify(search),
    signal: AbortSignal.timeout(12_000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("Partner feed unavailable");
  const raw = await response.text();
  if (raw.length > 2_000_000) throw new Error("Oversized partner response");
  return validateFeed(JSON.parse(raw), search, now);
}
export function validateFeed(data, search, now) {
  if (
    !data.search ||
    !["lat", "lng", "radius", "checkin", "checkout", "adults", "rooms", "currency"].every(
      (k) => data.search[k] === search[k],
    )
  )
    throw new Error("Partner search criteria do not match");
  const providers = (Array.isArray(data.providers) ? data.providers : [])
    .filter((p) => PROVIDERS.some((v) => v.id === p.id) && ["ok", "error"].includes(p.status))
    .map((p) => ({ id: p.id, status: p.status }));
  const properties = [];
  for (const p of (Array.isArray(data.properties) ? data.properties : []).slice(0, 100)) {
    if (
      typeof p.name !== "string" ||
      !p.name.trim() ||
      !Array.isArray(p.coordinates) ||
      !validCoordinates(...p.coordinates) ||
      !["resort", "hotel", "homestay", "rooms", "pg"].includes(p.kind)
    )
      continue;
    const offers = [];
    for (const o of (Array.isArray(p.offers) ? p.offers : []).slice(0, 4)) {
      const provider = PROVIDERS.find((x) => x.id === o.provider);
      const age = now - Date.parse(o.checkedAt);
      const url = provider && safeWebsite(o.url, provider.domain);
      if (
        !url ||
        !Number.isFinite(age) ||
        age < -60_000 ||
        age > 300_000 ||
        !providers.some((v) => v.id === provider.id && v.status === "ok") ||
        o.currency !== "INR" ||
        typeof o.total !== "number" ||
        !Number.isFinite(o.total) ||
        o.total <= 0 ||
        o.total > 100_000_000 ||
        !["included", "extra", "unknown"].includes(o.taxes)
      )
        continue;
      const r = o.rating;
      const rating =
        r &&
        [5, 10].includes(r.scale) &&
        typeof r.score === "number" &&
        r.score >= 0 &&
        r.score <= r.scale &&
        Number.isInteger(r.count) &&
        r.count >= 0
          ? { score: r.score, scale: r.scale, count: r.count }
          : null;
      offers.push({
        provider: provider.id,
        total: o.total,
        currency: "INR",
        taxes: o.taxes,
        rating,
        url,
        checkedAt: o.checkedAt,
        room: typeof o.room === "string" ? o.room.slice(0, 120) : "Room details on provider",
        cancellation:
          typeof o.cancellation === "string"
            ? o.cancellation.slice(0, 160)
            : "Check cancellation terms",
        meals: typeof o.meals === "string" ? o.meals.slice(0, 100) : "Check meal plan",
      });
    }
    if (!offers.length) continue;
    properties.push({
      id: `partner:${String(p.id).slice(0, 100)}`,
      name: p.name.trim().slice(0, 180),
      kind: p.kind,
      coordinates: p.coordinates.slice(0, 2),
      osmId: /^(node|way|relation)\/\d+$/.test(p.osmId || "") ? p.osmId : undefined,
      address: typeof p.address === "string" ? p.address.slice(0, 240) : "",
      website: safeWebsite(p.website),
      facilities: Array.isArray(p.facilities)
        ? p.facilities
            .filter((v) => typeof v === "string")
            .slice(0, 15)
            .map((v) => v.slice(0, 75))
        : [],
      phone: typeof p.phone === "string" ? p.phone.slice(0, 55) : null,
      source: "Licensed stay partner",
      sourceUrl: offers[0].url,
      offers,
    });
  }
  return { properties, providers };
}
