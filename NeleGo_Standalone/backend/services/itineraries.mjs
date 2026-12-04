import { getDestination, getDistrict, listCatalog, tourismTypes } from "../data/catalog.mjs";
import { distanceKm } from "./stays/service.mjs";
export class PlanError extends Error {}
function number(value, low, high, name) {
  if (!Number.isInteger(value) || value < low || value > high)
    throw new PlanError("Choose " + name + " between " + low + " and " + high + ".");
  return value;
}
export async function buildItinerary(db, body) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new PlanError("Send itinerary preferences.");
  if (body.useAI != null && typeof body.useAI !== "boolean")
    throw new PlanError("Choose an available planning mode.");
  if (
    body.preferences != null &&
    (typeof body.preferences !== "string" || body.preferences.length > 600)
  )
    throw new PlanError("Keep preferences within 600 characters.");
  const pace = body.pace ?? "standard";
  if (!["slow", "standard"].includes(pace)) throw new PlanError("Choose slow or standard pace.");
  const days = number(body.days ?? 2, 1, 14, "a duration in days"),
    partySize = number(body.partySize ?? 1, 1, 12, "a party size");
  const budget =
    body.budgetINR == null ? null : number(body.budgetINR, 1, 10000000, "a total INR budget");
  const interests = body.interests ?? [];
  if (
    !Array.isArray(interests) ||
    interests.length > 10 ||
    interests.some((i) => !tourismTypes.includes(i))
  )
    throw new PlanError("Choose interests from the destination categories.");
  const district =
    body.district == null
      ? null
      : typeof body.district === "string" && (await getDistrict(db, body.district));
  const chosen =
    body.destinationId == null
      ? null
      : typeof body.destinationId === "string" && (await getDestination(db, body.destinationId));
  if (
    district === false ||
    chosen === false ||
    (body.district != null && !district) ||
    (body.destinationId != null && !chosen) ||
    (district && chosen && district.id !== chosen.districtId)
  )
    throw new PlanError("Choose a destination within the selected district.");
  const guides = chosen
    ? [chosen]
    : (await listCatalog(db, { district: district?.id || "all" })).destinations;
  const matches = (p) => interests.reduce((n, t) => n + Number(p.types.includes(t)), 0);
  const anchor =
    chosen ||
    guides.toSorted(
      (a, b) => matches(b) - matches(a) || (a.popularRank ?? 99) - (b.popularRank ?? 99),
    )[0];
  const dailyBudget = budget === null ? null : Math.floor(budget / days);
  const radius = dailyBudget !== null && dailyBudget / partySize <= 2000 ? 30 : 70;
  const point = "ST_SetSRID(ST_MakePoint($1,$2),4326)::geography";
  const local = await db.all(
    "SELECT guide FROM destinations WHERE ST_DWithin(location," +
      point +
      ",$3) AND ($4::text IS NULL OR district_id=$4) ORDER BY location <-> " +
      point +
      ",id LIMIT 120",
    anchor.coordinates[1],
    anchor.coordinates[0],
    radius * 1000,
    district?.id || null,
  );
  const nearbyGuides = local.map((r) => r.guide);
  const candidates = nearbyGuides
    .filter((p) => p.id !== anchor.id && distanceKm(p.coordinates, anchor.coordinates) <= radius)
    .sort(
      (a, b) =>
        matches(b) - matches(a) ||
        distanceKm(a.coordinates, anchor.coordinates) -
          distanceKm(b.coordinates, anchor.coordinates),
    );
  const fromPlace = (p) => ({
    id: p.id,
    parentId: p.id,
    name: p.name,
    note: p.intro,
    coordinates: p.coordinates,
    source: p.source,
  });
  const queue = [fromPlace(anchor), ...candidates.map(fromPlace)];
  for (const p of [anchor, ...candidates]) {
    for (const n of p.nearby) {
      if (distanceKm(anchor.coordinates, n.coordinates) > radius) continue;
      if (district && !nearbyGuides.some((g) => distanceKm(g.coordinates, n.coordinates) < 1))
        continue;
      queue.push({
        id: null,
        parentId: p.id,
        name: n.name,
        note: n.note,
        coordinates: n.coordinates,
        source: p.source,
      });
    }
  }
  const unique = [];
  for (const p of queue) {
    if (
      !unique.some(
        (x) =>
          x.name.toLowerCase() === p.name.toLowerCase() ||
          distanceKm(x.coordinates, p.coordinates) < 0.22,
      )
    )
      unique.push(p);
  }
  const byId = new Map(nearbyGuides.map((g) => [g.id, g]));
  const priority = (s) =>
    distanceKm(anchor.coordinates, s.coordinates) /
    (1 + 0.7 * (byId.has(s.id) ? matches(byId.get(s.id)) : 0));
  unique.sort((a, b) =>
    a.id === anchor.id ? -1 : b.id === anchor.id ? 1 : priority(a) - priority(b),
  );
  const options = unique.slice(0, 32);
  const limit = Math.max(1, Math.min(pace === "slow" ? 1 : 2, Math.ceil(unique.length / days)));
  const schedule = Array.from({ length: days }, (_, i) => {
    const stops = unique.splice(0, limit);
    return {
      day: i + 1,
      stops,
      note: stops.length
        ? "Check opening times and road connections before setting out."
        : "Open day at your base. There are no further sourced stops in this cluster.",
      budgetTargetINR: dailyBudget === null ? null : dailyBudget + Number(i < budget % days),
    };
  });
  return {
    mode: "guide",
    pace,
    candidates: options,
    base: { id: anchor.id, name: anchor.name, district: anchor.district },
    days,
    partySize,
    interests,
    budgetINR: budget,
    clusterRadiusKm: radius,
    schedule,
    season: anchor.season,
    source: anchor.source,
    pricingNote:
      "Budget targets divide your own total across the trip. Check fares, accommodation and admission separately.",
    distanceType: "straight-line cluster; use the map for driving estimates",
  };
}
