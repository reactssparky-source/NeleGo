import {
  getDestination,
  getDistrict,
  listCatalog,
  tourismTypes,
  localStays,
} from "../data/catalog.mjs";
import { buildItinerary, PlanError } from "./itineraries.mjs";
import { distanceKm } from "./stays/service.mjs";
import { anchorForDistrict, ranked } from "./chat/retrieval.mjs";
import { arrangeTrip } from "./chat/ai-itinerary.mjs";
import { hasGroq } from "./chat/groq.mjs";
const stop = (p) => ({
  id: p.id,
  name: p.name,
  coordinates: p.coordinates,
  note: p.intro,
  source: p.source,
  parentId: p.id,
});
const key = (p) => p.id || p.parentId + "#" + p.name;
const dateOK = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
async function check(db, b) {
  if (!b || typeof b !== "object" || Array.isArray(b))
    throw new PlanError("Provide trip preferences.");
  if (
    b.originId != null &&
    (typeof b.originId !== "string" || !(await getDestination(db, b.originId)))
  )
    throw new PlanError("Choose a starting location from the map.");
  if (b.startDate != null && !dateOK(b.startDate))
    throw new PlanError("Use a real start date in YYYY-MM-DD format.");
  for (const k of ["specialRequirements", "preferences"])
    if (b[k] != null && (typeof b[k] !== "string" || b[k].length > 600))
      throw new PlanError("Keep travel notes under 600 characters.");
  for (const [k, opts] of Object.entries({
    transport: ["car", "bus", "rail", "walk", "mixed"],
    style: ["family", "solo", "group"],
    accommodation: ["hotel", "resort", "homestay", "rooms", "pg"],
  }))
    if (b[k] != null && !opts.includes(b[k])) throw new PlanError("Unknown " + k + " preference.");
  const districts = b.districts ?? (b.district ? [b.district] : []);
  if (
    !Array.isArray(districts) ||
    districts.length > 12 ||
    districts.some((s) => typeof s !== "string")
  )
    throw new PlanError("Choose up to 12 districts from the directory.");
  const found = await Promise.all(districts.map(async (s) => await getDistrict(db, s)));
  if (found.some((x) => !x)) throw new PlanError("Choose up to 12 districts from the directory.");
  return [...new Set(found.map((x) => x.id))];
}
function day(n, stops, budget, days) {
  return {
    day: n,
    stops,
    note: stops.length
      ? "Confirm visiting conditions before setting out."
      : "Flexible day at your base.",
    budgetTargetINR:
      budget === null ? null : Math.floor(budget / days) + Number(n <= budget % days),
  };
}
async function pairMatrix(road, points) {
  return road?.matrix && points.length > 1 ? await road.matrix(points) : null;
}
export async function makeJourney(
  db,
  prefs,
  { road, env = {}, fetcher = fetch, reserve = () => false } = {},
) {
  const districts = await check(db, prefs),
    multi = districts.length > 1,
    start = prefs.originId ? await getDestination(db, prefs.originId) : null;
  if (multi && districts.length > (prefs.days ?? 2))
    throw new PlanError(
      "Allow at least one day for each requested district, or choose fewer districts.",
    );
  const seed = {
    ...prefs,
    district: multi ? undefined : districts[0],
    destinationId: prefs.destinationId || undefined,
  };
  if (!seed.destinationId && !districts.length && start) seed.destinationId = start.id;
  let p = await buildItinerary(db, seed);
  if (multi) {
    const groups = await Promise.all(
      districts.map(async (id) => {
        const district = await getDistrict(db, id);
        const candidates = (
          await ranked(db, {
            districts: [id],
            interests: p.interests,
            saved: prefs.savedIds || [],
            style: prefs.style,
            limit: 8,
          })
        ).map((x) => x.place);
        const chosen = prefs.destinationId && candidates.find((x) => x.id === prefs.destinationId);
        const anchor = chosen || candidates[0] || (await anchorForDistrict(db, district));
        return {
          id,
          anchor,
          stops: [anchor, ...candidates.filter((x) => x.id !== anchor.id)].map(stop),
        };
      }),
    );
    const points = [...(start ? [start] : []), ...groups.map((g) => g.anchor)];
    const mat = await pairMatrix(road, points);
    const idx = (x) => points.indexOf(x);
    const metric = (a, b) => {
      const meters = mat?.distances[idx(a)]?.[idx(b)];
      return typeof meters === "number" ? meters / 1000 : distanceKm(a.coordinates, b.coordinates);
    };
    const remaining = [...groups],
      ordered = [];
    let cursor = start || groups[0].anchor;
    while (remaining.length) {
      remaining.sort((a, b) => metric(cursor, a.anchor) - metric(cursor, b.anchor));
      const g = remaining.shift();
      ordered.push(g);
      cursor = g.anchor;
    }
    const total = p.days,
      n = ordered.length,
      allStops = [],
      schedule = [];
    let dayNo = 1;
    for (const [i, g] of ordered.entries()) {
      const count = Math.floor(total / n) + Number(i < total % n);
      const chunk = Math.max(
        1,
        Math.min(p.pace === "slow" ? 1 : 2, Math.ceil(g.stops.length / count)),
      );
      g.stops.forEach((s) => {
        s.districtId = g.id;
      });
      allStops.push(...g.stops);
      for (let j = 0; j < count; j++)
        schedule.push({
          ...day(dayNo++, g.stops.slice(j * chunk, (j + 1) * chunk), p.budgetINR, total),
          districtId: g.id,
        });
    }
    const b = ordered[0].anchor;
    p = {
      ...p,
      base: { id: b.id, name: b.name, district: b.district },
      source: b.source,
      season: b.season,
      candidates: allStops.slice(0, 96),
      schedule,
      districtOrder: ordered.map((g) => g.id),
      orderBasis: mat
        ? "OSRM driving matrix with geographical fallback for unconnected points"
        : "geographical proximity; road estimates unavailable",
    };
  } else p.districtOrder = districts;
  if (prefs.useAI === true) {
    if (!hasGroq(env)) p.notice = "Groq is not connected. The district guide arranged these stops.";
    else if (!(await reserve())) p.notice = "AI quota reached. The guide arranged this trip.";
    else
      try {
        p = await arrangeTrip(p, prefs.preferences || "", { env, fetcher });
      } catch {
        p.notice = "Groq did not return a verified plan. The guide arranged these stops.";
      }
  }
  return finalize(db, p, prefs, road);
}
export async function finalize(db, plan, prefs, road) {
  const { candidates, ...p } = plan,
    origin = prefs.originId ? await getDestination(db, prefs.originId) : null,
    base = await getDestination(db, p.base.id);
  const points = [],
    indices = new Map();
  const add = (s) => {
    const k = s.coordinates.join(",");
    if (!indices.has(k)) {
      indices.set(k, points.length);
      points.push(s);
    }
  };
  if (origin) add(origin);
  for (const d of p.schedule) for (const s of d.stops) add(s);
  const matrix = await pairMatrix(road, points);
  let last = origin;
  const perDay = p.budgetINR == null ? null : p.budgetINR / (p.days * p.partySize);
  p.schemaVersion = 1;
  p.overview = {
    title:
      p.base.name +
      (p.districtOrder?.length > 1
        ? " and a journey across " + p.districtOrder.length + " districts"
        : " travel plan"),
    startingLocation: origin ? { id: origin.id, name: origin.name } : null,
    destination: p.base,
    days: p.days,
    travellers: p.partySize,
    interests: p.interests,
    startDate: prefs.startDate || null,
    transport: prefs.transport || "mixed",
    style: prefs.style || null,
    accommodation: prefs.accommodation || null,
    specialRequirements: prefs.specialRequirements || null,
    budgetCategory:
      perDay === null
        ? "unspecified"
        : perDay <= 2200
          ? "compact planning radius"
          : "flexible planning radius",
    perPersonPerDayTargetINR: perDay === null ? null : Math.floor(perDay),
  };
  const seen = new Set();
  if (p.schedule.length !== p.days)
    throw new PlanError("The itinerary length could not be validated.");
  for (const [i, d] of p.schedule.entries()) {
    d.day = i + 1;
    d.date = prefs.startDate
      ? new Date(Date.parse(prefs.startDate) + i * 86400000).toISOString().slice(0, 10)
      : null;
    d.legs = [];
    for (const s of d.stops) {
      const owner = await getDestination(db, s.parentId || s.id || "");
      if (
        !owner ||
        seen.has(key(s)) ||
        !(s.id
          ? owner.id === s.id && owner.name === s.name
          : owner.nearby.some(
              (n) => n.name === s.name && distanceKm(n.coordinates, s.coordinates) < 0.01,
            ))
      )
        throw new PlanError("A stop is no longer in the guide. Rebuild this itinerary.");
      seen.add(key(s));
      if (last && last.coordinates.join(",") !== s.coordinates.join(",")) {
        const a = indices.get(last.coordinates.join(",")),
          b = indices.get(s.coordinates.join(","));
        const m = matrix?.distances[a]?.[b],
          t = matrix?.durations[a]?.[b];
        const ok = typeof m === "number" && typeof t === "number";
        d.legs.push({
          from: last.name,
          to: s.name,
          straightLineKm: distanceKm(last.coordinates, s.coordinates),
          roadDistanceKm: ok ? m / 1000 : null,
          drivingMinutes: ok ? t / 60 : null,
          source: ok ? "OSRM / OpenStreetMap" : null,
          liveTraffic: false,
        });
      }
      last = s;
    }
    for (const s of d.optionalStops || []) {
      const parent = await getDestination(db, s.parentId || s.id || "");
      if (
        !parent ||
        seen.has(key(s)) ||
        !(s.id
          ? parent.id === s.id && parent.name === s.name
          : parent.nearby.some(
              (n) => n.name === s.name && distanceKm(n.coordinates, s.coordinates) < 0.01,
            ))
      )
        throw new PlanError("An optional stop is no longer in the guide.");
      seen.add(key(s));
    }
    const local = d.stops[0]
      ? await getDestination(db, d.stops[0].parentId || d.stops[0].id)
      : null;
    const label = local?.district || base.district;
    d.activities = {
      morning: d.stops[0]
        ? "Explore " + d.stops[0].name + ". " + d.stops[0].note
        : "Keep the morning flexible.",
      afternoon: d.stops[1]
        ? "Continue to " + d.stops[1].name + ". " + d.stops[1].note
        : d.stops[0]
          ? "Allow time for the main stop and a meal locally."
          : "An open afternoon at your base.",
      evening: "Return to your base and confirm the next day’s access and transport.",
    };
    const anchor = d.stops.at(-1) || last || base;
    const stays = (await localStays(db, anchor.coordinates, 20, distanceKm))
      .filter((s) => !prefs.accommodation || s.kind === prefs.accommodation)
      .slice(0, 2);
    d.accommodationArea = label + " district";
    d.accommodation = stays.map((s) => ({
      id: s.id,
      name: s.name,
      kind: s.kind,
      source: s.sourceUrl,
    }));
    d.budgetTargetINR = day(d.day, [], p.budgetINR, p.days).budgetTargetINR;
  }
  p.travelTip = base.tip;
  p.transportNote = ["bus", "rail"].includes(prefs.transport)
    ? "Confirm bus or rail timetables with the operator. Map figures describe driving only."
    : "Check the final approach and access with the site operator.";
  return p;
}
export async function editJourney(db, current, op, prefs, road) {
  const p = structuredClone(current.plan);
  p.mode = "guide";
  delete p.notice;
  const old = p.schedule.flatMap((d) => d.stops);
  const existing = [...old, ...p.schedule.flatMap((d) => d.optionalStops || [])];
  if (op.action === "duration") {
    if (!Number.isInteger(op.days) || op.days < 1 || op.days > 14)
      throw new PlanError("Choose 1–14 days.");
    if (op.days < (p.districtOrder?.length || 0))
      throw new PlanError(
        "Choose at least one day for each district or specify which districts to remove.",
      );
    while (p.schedule.length < op.days)
      p.schedule.push(day(p.schedule.length + 1, [], p.budgetINR, op.days));
    if (p.districtOrder?.length > 1 && op.days < p.days) {
      const groups = p.districtOrder.map((g) => p.schedule.filter((d) => d.districtId === g));
      let n = p.days;
      while (n > op.days) {
        const largest = groups.toSorted((a, b) => b.length - a.length)[0];
        largest.pop();
        n--;
      }
      p.schedule = groups.flat();
    } else p.schedule = p.schedule.slice(0, op.days);
    p.days = op.days;
    prefs.days = p.days;
  } else if (op.action === "preferences") {
    if (op.party != null) {
      if (!Number.isInteger(op.party) || op.party < 1 || op.party > 12)
        throw new PlanError("Choose 1–12 travellers.");
      p.partySize = prefs.partySize = op.party;
    }
    if (op.budget != null) {
      if (!Number.isInteger(op.budget) || op.budget < 1 || op.budget > 10000000)
        throw new PlanError("Choose a budget between ₹1 and ₹10,000,000.");
      p.budgetINR = prefs.budgetINR = op.budget;
    }
    if (op.startDate) {
      if (!dateOK(op.startDate)) throw new PlanError("Use a real travel date.");
      prefs.startDate = op.startDate;
    }
  } else if (op.action === "origin") {
    if (!op.originId || !(await getDestination(db, op.originId)))
      throw new PlanError("Which mapped place should the trip start from?");
    prefs.originId = op.originId;
  } else if (op.action === "cheaper") {
    if (op.budget != null) {
      prefs.budgetINR = p.budgetINR = op.budget;
    }
    for (const d of p.schedule) {
      if (d.stops.length > 1) d.stops = d.stops.slice(0, 1);
      d.optionalStops = [];
    }
    p.pace = prefs.pace = "slow";
    p.notice =
      "Kept one main stop per day to limit transfers. Confirm actual costs with operators.";
  } else if (op.action === "remove-adventure") {
    for (const d of p.schedule) {
      const ids = [...d.stops, ...(d.optionalStops || [])].map((s) => s.parentId || s.id);
      const removed = new Set(
        (
          await db.all(
            "SELECT destination_id FROM destination_types WHERE destination_id=ANY($1::text[]) AND type='hill-station'",
            ids,
          )
        ).map((x) => x.destination_id),
      );
      const keep = (s) => !removed.has(s.parentId || s.id);
      d.stops = d.stops.filter(keep);
      d.optionalStops = (d.optionalStops || []).filter(keep);
    }
    p.interests = prefs.interests = p.interests.filter((t) => t !== "hill-station");
    p.notice = "Removed hill activities. Use the free time for a local visit.";
  } else {
    const ordinal = op.index ?? 1,
      replace = op.action === "replace";
    const target = replace ? old[ordinal] : old.at(-1) || stop(await getDestination(db, p.base.id));
    if (!target) throw new PlanError("That stop is outside the current itinerary.");
    const focus = await getDestination(db, target.parentId || target.id),
      targetDay = p.schedule.find((d) => d.stops.includes(target));
    const possible = (
      await ranked(db, {
        origin: focus,
        districts: p.districtOrder?.length > 1 ? [targetDay?.districtId || focus.districtId] : [],
        interests: op.types || [],
        strictType: Boolean(op.types?.length),
        near: true,
        limit: 52,
      })
    ).filter(
      (r) =>
        !existing.some(
          (s) => s.id === r.id || distanceKm(s.coordinates, r.place.coordinates) < 0.22,
        ) && (replace || !op.types?.length ? r.km <= 80 : r.km <= 120),
    );
    if (!possible.length && !op.types?.length) {
      const parents = [
        focus,
        ...(
          await Promise.all(
            p.schedule
              .flatMap((d) => d.stops)
              .map(async (s) => await getDestination(db, s.parentId || s.id)),
          )
        ).filter(Boolean),
      ];
      for (const par of parents)
        for (const n of par.nearby) {
          const km = distanceKm(focus.coordinates, n.coordinates);
          if (
            km <= 80 &&
            !existing.some(
              (s) => s.name === n.name || distanceKm(s.coordinates, n.coordinates) < 0.22,
            )
          )
            possible.push({
              km,
              place: par,
              child: {
                id: null,
                parentId: par.id,
                name: n.name,
                note: n.note,
                coordinates: n.coordinates,
                source: par.source,
              },
            });
        }
      possible.sort((a, b) => a.km - b.km);
    }
    if (!possible.length && replace && old.length > ordinal + 1 && !op.types?.length) {
      const next = old[ordinal + 1],
        other = p.schedule.find((d) => d.stops.includes(next));
      if (other.districtId === targetDay.districtId) {
        const ai = targetDay.stops.indexOf(target),
          bi = other.stops.indexOf(next);
        targetDay.stops[ai] = next;
        other.stops[bi] = target;
        p.notice =
          "All nearby guide stops were already on this trip, so the two stops changed visiting order.";
        return finalize(db, p, prefs, road);
      }
    }
    if (!possible.length)
      throw new PlanError(
        "There is no additional matching stop in this part of the catalog within the search radius. Your trip is still saved.",
      );
    const addition = possible[0].child || stop(possible[0].place);
    if (replace) {
      targetDay.stops[targetDay.stops.indexOf(target)] = addition;
    } else {
      const eligible = p.schedule.filter(
        (d) =>
          !p.districtOrder?.length ||
          !d.districtId ||
          d.districtId === addition.districtId ||
          d.districtId === possible[0].place.districtId,
      );
      const available =
        eligible.find((d) => d.stops.length < (p.pace === "slow" ? 1 : 2)) || eligible.at(-1);
      if (!available) throw new PlanError("There is no eligible day in this district.");
      if (available.stops.length >= (p.pace === "slow" ? 1 : 2)) {
        available.optionalStops ||= [];
        if (available.optionalStops.length >= 2)
          throw new PlanError(
            "This day already has two optional stops. Ask to replace one of the main stops or extend the trip.",
          );
        available.optionalStops.push(addition);
        p.notice = "Added an optional stop. Your dates, pace and main stops stay as planned.";
      } else available.stops.push(addition);
    }
    if (op.types?.length)
      p.interests = prefs.interests = [...new Set([...p.interests, ...op.types])].filter((t) =>
        tourismTypes.includes(t),
      );
  }
  return finalize(db, p, prefs, road);
}
