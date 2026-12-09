import { clarifyIntent } from "./interpret.mjs";
import { getDestination, getDistrict, localStays } from "../../data/catalog.mjs";
import { distanceKm, findStays, readSearch } from "../stays/service.mjs";
import { createGuideAnswer } from "./guide.mjs";
import { replyToChat } from "./service.mjs";
import { understand } from "./intent.mjs";
import { card, ranked, anchorForDistrict } from "./retrieval.mjs";
import { readMemory, remember, readTrip, saveTrip, savedIds } from "./memory.mjs";
import { makeJourney, editJourney } from "../journeys.mjs";
import { describePlan } from "./ai-itinerary.mjs";
import { PlanError } from "../itineraries.mjs";
const citation = (p) => ({ id: p.id, name: p.name, source: p.source });
const nearbyStays = async (db, p) => await localStays(db, p.coordinates, 20, distanceKm);
const strip = (s) => ({
  id: s.id,
  name: s.name,
  kind: s.kind,
  coordinates: s.coordinates,
  address: s.address,
  facilities: s.facilities || [],
  phone: s.phone || null,
  website: s.website || null,
  contact: s.contactUrl || null,
  source: s.sourceUrl,
  distanceKm: s.distanceKm,
  offers: s.offers || [],
});
function operation(msg, u) {
  if (/reduc|shorten|extend|days? instead/.test(msg) && u.days)
    return { action: "duration", days: u.days };
  if (/start|origin/.test(msg))
    return { action: "origin", originId: u.origin?.id || u.places[0]?.id };
  if (/cheap|budget|afford/.test(msg)) return { action: "cheaper", budget: u.budget };
  if (/remov|avoid/.test(msg) && /adventure|trek|hik/.test(msg))
    return { action: "remove-adventure" };
  if (/replace|swap/.test(msg)) {
    const m = msg.match(/(?:stop|destination)\s*(\d+)|(\d+)(?:st|nd|rd|th)/);
    const index = m ? Number(m[1] || m[2]) - 1 : /first/.test(msg) ? 0 : /third/.test(msg) ? 2 : 1;
    return { action: "replace", index, types: u.interest };
  }
  if (/add|include/.test(msg)) return { action: "add", types: u.interest };
  if (u.party || u.budget || u.startDate)
    return { action: "preferences", party: u.party, budget: u.budget, startDate: u.startDate };
  throw new PlanError("Which change would you like to make to the saved trip?");
}
const matchKind = (p, kind, facilities) =>
  (!kind || p.kind === kind) &&
  facilities.every((f) => (p.facilities || []).some((v) => v.toLowerCase() === f.toLowerCase()));
async function staysFor(db, place, u, options) {
  let all = place
      ? await localStays(db, place.coordinates, 20, distanceKm, u.kind || null)
      : (
          await db.all(
            `SELECT data FROM accommodations
            WHERE ($1::text IS NULL OR kind=$1)
              AND NOT EXISTS (SELECT 1 FROM unnest($2::text[]) AS requested(facility)
                WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements_text(data->'facilities') AS listed(value)
                  WHERE lower(value)=lower(facility)))
            ORDER BY data->>'source'='OpenStreetMap',name,id LIMIT 100`,
            u.kind || null,
            u.facilities,
          )
        ).map((r) => ({
          ...r.data,
          distanceKm: null,
          offers: [],
        })),
    providers = [],
    providersChecked = false;
  if (place && u.startDate && u.endDate) {
    const params = new URLSearchParams({
      label: place.name,
      lat: String(place.coordinates[0]),
      lng: String(place.coordinates[1]),
      radius: "20",
      checkin: u.startDate,
      checkout: u.endDate,
      adults: String(u.party || 1),
      rooms: "1",
    });
    const search = readSearch(params);
    const live = await findStays(search, { ...options, directory: all });
    all = live.properties;
    providers = live.providers;
    providersChecked = true;
  }
  const matches = all
    .filter((p) => matchKind(p, u.kind, u.facilities))
    .sort((a, b) =>
      u.style === "family"
        ? Number(/play area|family/i.test((b.facilities || []).join(" "))) -
            Number(/play area|family/i.test((a.facilities || []).join(" "))) ||
          a.distanceKm - b.distanceKm
        : a.distanceKm - b.distanceKm,
    );
  // Include a direct operator contact alongside nearby map listings, where available.
  const shortlist = matches.slice(0, 4);
  const direct = matches.find((p) => p.source !== "OpenStreetMap" && p.website);
  if (direct && !shortlist.includes(direct)) shortlist[3] = direct;
  const selected = shortlist.map(strip);
  return {
    near: place?.name || "Karnataka",
    properties: selected,
    providers,
    providersChecked,
    distanceType: "straight-line",
    note: selected.length
      ? providersChecked
        ? "Rates below come only from matching provider responses."
        : "Directory matches have no live quote. Supply check-in and check-out dates for partner offers."
      : "No sourced " +
        (u.kind || "accommodation") +
        " listing matches these preferences " +
        (place ? "within 20 km" : "in the local directory") +
        ". Nearby stays can search the map for additional properties.",
  };
}
export async function concierge(
  db,
  input,
  { owner, user, road, env, fetcher, reserve, staysOptions = {}, selectionChanged = false },
) {
  const u = await clarifyIntent(await understand(db, input.message), input, {
      env,
      fetcher,
      reserve,
    }),
    q = input.message.toLowerCase(),
    memory = await readMemory(db, owner),
    trip = await readTrip(db, owner),
    saved = await savedIds(db, owner);
  if (
    trip &&
    !u.plan &&
    !u.compare &&
    !u.edit &&
    !u.places.length &&
    !u.districts.length &&
    (u.party || u.startDate || u.budget) &&
    !u.lodging &&
    !u.near &&
    !/suggest|recommend|find|what|where|how/.test(q)
  ) {
    u.edit = true;
    u.tags.push("edit");
  }
  if (
    trip &&
    memory.pendingOrigin &&
    (u.origin || u.places.length || u.districts.length) &&
    !u.plan &&
    !u.compare
  ) {
    u.edit = true;
    u.tags.push("edit");
  }
  const pref = { ...(memory.preferences || {}) };
  const districtKey = pref.preferredDistrict || user?.homeDistrict;
  const preferred = districtKey ? await getDistrict(db, districtKey) : null;
  if (
    (u.budget != null && (u.budget < 1 || u.budget > 10000000)) ||
    (u.party != null && (u.party < 1 || u.party > 12)) ||
    (u.days != null && (u.days < 1 || u.days > 14))
  )
    throw new PlanError("Use a budget of ₹1–10,000,000, 1–12 travellers and 1–14 days.");
  const previously = (
    await Promise.all((memory.lastPlaces || []).map(async (id) => await getDestination(db, id)))
  ).filter(Boolean);
  const selected = input.destinationId ? await getDestination(db, input.destinationId) : null;
  const named = u.places,
    explicitLocation = u.districts[0] ? await anchorForDistrict(db, u.districts[0]) : null;
  const focus =
    named[0] ||
    u.origin ||
    explicitLocation ||
    (selectionChanged ? selected : null) ||
    previously[0] ||
    selected ||
    (preferred && (await anchorForDistrict(db, preferred)));
  const priorInterests = pref.interests || [],
    interests = u.interest.length ? u.interest : priorInterests;
  const flags = new Set(u.tags),
    notes = [],
    links = [],
    recs = [],
    comparison = [],
    extras = {};
  let itinerary = null,
    revision = null,
    mode = "guide",
    notice = null,
    topic = null;
  const cited = new Map(),
    cite = (p) => {
      if (p) cited.set(p.id, citation(p));
    };
  const memorized = {
    ...pref,
    interests,
    ...Object.fromEntries(
      Object.entries({
        budgetINR: u.budget,
        partySize: u.party,
        style: u.style,
        accommodation: u.kind,
        pace: u.pace,
        transport: u.transport,
        startDate: u.startDate,
        originId: u.origin?.id,
        specialRequirements: u.special,
        days: u.days,
      }).filter(([, v]) => v != null),
    ),
  };
  let editFailed = false;
  if (u.edit) {
    if (input.tripRevision != null && trip && input.tripRevision !== trip.revision) {
      const e = Error(
        "Your saved trip has changed. Ask to show the current itinerary before editing it.",
      );
      e.status = 409;
      throw e;
    }
    topic = "plan";
    if (!trip) {
      notes.push(
        "There isn’t a saved itinerary to edit yet. Which place and how many days do you have in mind?",
      );
      editFailed = true;
    } else {
      const prefs = { ...trip.preferences };
      try {
        itinerary = await editJourney(
          db,
          trip,
          memory.pendingOrigin
            ? {
                action: "origin",
                originId: u.origin?.id || u.places[0]?.id || explicitLocation?.id,
              }
            : operation(q, u),
          prefs,
          road,
        );
        revision = await saveTrip(db, owner, trip.revision, prefs, itinerary);
        notes.push("I’ve updated your saved trip. " + describePlan(itinerary));
        cite(await getDestination(db, itinerary.base.id));
      } catch (e) {
        if (!(e instanceof PlanError)) throw e;
        notes.push(e.message);
        if (/which mapped place/i.test(e.message))
          await remember(db, owner, { pendingOrigin: true });
        editFailed = true;
      }
    }
  } else if (
    /(?:show|open|recall|what is|what.s|view|resume).*(?:my|saved|current|last) (?:itinerary|plan|trip)/.test(
      q,
    ) &&
    trip
  ) {
    itinerary = trip.plan;
    revision = trip.revision;
    topic = "plan";
    notes.push(describePlan(itinerary));
    cite(await getDestination(db, itinerary.base.id));
  } else if (u.plan) {
    let districtIds = u.districts
      .map((d) => d.id)
      .filter(
        (id) =>
          !(u.origin && u.districts.length > 1 && u.origin.districtId === id && /\bfrom\b/.test(q)),
      );
    const wanted = named.find((p) => !u.origin || p.id !== u.origin.id);
    const dates = u.startDate || pref.startDate;
    const choices = {
      origin: u.origin || (pref.originId && (await getDestination(db, pref.originId))) || null,
      interests,
      style: u.style || pref.style,
      accommodation: u.kind || pref.accommodation,
      saved,
      previous: memory.lastPlaces || [],
      budget: u.budget ?? pref.budgetINR ?? null,
      party: u.party || pref.partySize || 1,
      days: u.days || pref.days || 2,
      adventure: u.adventure,
    };
    const suggestion = (
      await ranked(db, {
        ...choices,
        districts: districtIds.length
          ? districtIds
          : preferred && !wanted && !u.origin
            ? [preferred.id]
            : [],
        limit: 1,
      })
    )[0]?.place;
    const anchor =
      wanted ||
      explicitLocation ||
      (/there|selected|this place|nearby/.test(q) ? focus : null) ||
      suggestion ||
      focus;
    if (!districtIds.length && /road trip/.test(q) && choices.days >= 3 && anchor) {
      districtIds = [anchor.districtId];
      const near = (await ranked(db, { origin: anchor, near: true, limit: 100 })).map(
        (r) => r.place,
      );
      for (const place of near)
        if (!districtIds.includes(place.districtId)) {
          districtIds.push(place.districtId);
          if (districtIds.length >= Math.min(4, Math.ceil(choices.days / 2))) break;
        }
    }
    const prefs = {
      destinationId: anchor?.id,
      originId: choices.origin?.id || null,
      districts: districtIds,
      days: choices.days,
      partySize: choices.party,
      budgetINR: choices.budget,
      pace: u.pace || pref.pace || "standard",
      startDate: dates || null,
      interests,
      style: choices.style || null,
      transport: u.transport || pref.transport || null,
      accommodation: u.kind || pref.accommodation || null,
      specialRequirements: u.special || pref.specialRequirements || null,
      preferences: input.message,
      useAI:
        input.provider === "groq" || (input.useAI && !input.provider && Boolean(env.GROQ_API_KEY)),
      savedIds: saved,
    };
    if (prefs.districts.length === 1 && anchor?.districtId !== prefs.districts[0])
      prefs.destinationId = (
        await anchorForDistrict(db, await getDistrict(db, prefs.districts[0]))
      ).id;
    itinerary = await makeJourney(db, prefs, { road, env, fetcher, reserve });
    revision = await saveTrip(
      db,
      owner,
      trip?.revision || 0,
      { ...prefs, preferences: u.special || "" },
      itinerary,
    );
    topic = "plan";
    mode = itinerary.mode;
    notice = itinerary.notice;
    notes.push(describePlan(itinerary));
    cite(await getDestination(db, itinerary.base.id));
    if (!u.party && !pref.partySize && u.style === "family")
      notes.push("The budget currently uses one traveller. How many people are travelling?");
  }
  const target = (itinerary && (await getDestination(db, itinerary.base.id))) || focus;
  if (u.compare && !u.edit) {
    const lastComparison = (
      await Promise.all(
        (memory.lastComparison || []).map(async (id) => await getDestination(db, id)),
      )
    ).filter(Boolean);
    const list = (
      named.length >= 2
        ? named
        : [...named, ...(lastComparison.length ? lastComparison : previously.slice(0, 2))]
    )
      .filter((p, i, a) => a.findIndex((v) => v.id === p.id) === i)
      .slice(0, 5);
    if (list.length < 2) notes.push("Which two places would you like to compare?");
    else {
      for (const p of list) {
        cite(p);
        comparison.push({
          ...card(p),
          accommodation: (await nearbyStays(db, p)).slice(0, 2).map((s) => s.name),
        });
      }
      notes.push(
        comparison
          .map(
            (c) =>
              c.name +
              " · " +
              c.district +
              " · " +
              c.category +
              "\n" +
              c.intro +
              "\nSeason: " +
              c.season +
              ". Suggested time: " +
              c.duration +
              ".",
          )
          .join("\n\n"),
      );
      if (u.style === "family")
        notes.push("For your family, compare the access notes and walking conditions below.");
    }
    topic = "comparison";
  }
  if (
    (flags.has("nearby") ||
      flags.has("discovery") ||
      flags.has("district") ||
      (flags.has("budget") && !itinerary)) &&
    !u.compare &&
    !u.edit &&
    (!itinerary || u.near || /\bsuggest|recommend|places to visit/.test(q)) &&
    (!u.lodging || (u.near && /attraction|historical place/.test(q)))
  ) {
    const origin =
      u.origin ||
      (u.near ? target : null) ||
      (pref.originId && (await getDestination(db, pref.originId)));
    const districtScope = u.near
      ? []
      : u.districts.length
        ? u.districts.map((d) => d.id)
        : preferred
          ? [preferred.id]
          : [];
    const found = await ranked(db, {
      origin,
      districts: districtScope,
      interests,
      saved,
      previous: memory.lastPlaces || [],
      budget: memorized.budgetINR,
      party: memorized.partySize || 1,
      days: memorized.days || 2,
      style: memorized.style,
      accommodation: memorized.accommodation,
      adventure: u.adventure,
      near: u.near,
      strictType: u.interest.length > 0,
      limit: 4,
    });
    if (u.districts.length && !u.near)
      notes.push(
        u.districts
          .map((d) => d.description)
          .slice(0, 2)
          .join(" "),
      );
    for (const r of found) {
      cite(r.place);
      recs.push({ ...card(r.place), reasons: r.reasons, straightLineKm: r.km });
    }
    if (recs.length)
      notes.push(
        (u.near && origin
          ? "Closest catalog matches to " + origin.name + " by straight-line distance:\n"
          : "Places to consider:\n") +
          recs
            .map(
              (r) =>
                r.name +
                " · " +
                r.district +
                (r.straightLineKm !== null
                  ? " · " + r.straightLineKm.toFixed(1) + " km straight-line"
                  : "") +
                "\n" +
                r.reasons[0],
            )
            .join("\n"),
      );
    else notes.push("No catalog destinations matched that district and interest.");
    topic ||= "explore";
  }
  if (u.lodging && !u.edit) {
    const statewide =
      !itinerary &&
      !u.near &&
      !u.places.length &&
      !u.districts.length &&
      u.facilities.length > 0 &&
      !/here|there|this/.test(q);
    if (!target && !statewide) notes.push("Which destination should I search around?");
    else {
      const lodging = await staysFor(
        db,
        statewide ? null : target,
        { ...u, kind: u.kind || pref.accommodation || null, style: u.style || pref.style || null },
        staysOptions,
      );
      extras.lodging = lodging;
      notes.push(
        (statewide ? "Karnataka operator directory" : "Stays near " + target.name) +
          "\n" +
          lodging.properties
            .map(
              (s) =>
                s.name +
                " · " +
                s.kind +
                (s.distanceKm !== null
                  ? " · " + s.distanceKm.toFixed(1) + " km straight-line"
                  : " · " + s.address),
            )
            .join("\n") +
          (lodging.properties.length ? "\n" : "") +
          lodging.note,
      );
      cite(target);
    }
    topic ||= "stays";
  }
  if ((flags.has("route") || flags.has("transport")) && !u.edit) {
    const ends =
      named.length >= 2
        ? named
        : u.origin && named.some((p) => p.id !== u.origin.id)
          ? [u.origin, named.find((p) => p.id !== u.origin.id)]
          : [];
    if (ends.length >= 2) {
      const [a, b] = ends,
        route = await road(a, b);
      extras.route = route;
      cite(a);
      cite(b);
      notes.push(
        a.name +
          " to " +
          b.name +
          " · " +
          (route.status === "ok"
            ? route.distanceKm.toFixed(1) +
              " km by road, about " +
              Math.ceil(route.durationMinutes) +
              " min by car. No live traffic."
            : route.straightLineKm.toFixed(1) +
              " km straight-line. A road estimate is unavailable."),
      );
    } else if (flags.has("route")) notes.push("Which two places should the driving route connect?");
    if (flags.has("transport")) {
      notes.push(
        "For buses and trains, check the operator’s timetable for your date. Driving estimates do not give rail or bus journey times.",
      );
      links.push(
        { name: "KSRTC bus enquiry", url: "https://www.ksrtc.in/" },
        { name: "Indian Railways enquiry", url: "https://enquiry.indianrail.gov.in/" },
      );
    }
    topic ||= "transport";
  }
  if (flags.has("budget") && !u.edit) {
    const amount = memorized.budgetINR,
      people = memorized.partySize || 1,
      days = memorized.days || 2;
    extras.budget = {
      totalINR: amount ?? null,
      travellers: people,
      days,
      targetPerPersonPerDayINR: amount ? Math.floor(amount / (people * days)) : null,
      verifiedCosts: [],
    };
    notes.push(
      amount
        ? "₹" +
            amount.toLocaleString("en-IN") +
            " across " +
            days +
            " days and " +
            people +
            " traveller" +
            (people > 1 ? "s" : "") +
            " gives a planning target of ₹" +
            extras.budget.targetPerPersonPerDayINR.toLocaleString("en-IN") +
            " per person per day. Check transport, rooms and entry charges separately."
        : "Keeping stops in one area reduces the number of transfers. What total budget should I plan around?",
    );
    topic ||= "budget";
  }
  if (
    !notes.length ||
    ((flags.has("season") || flags.has("heritage")) &&
      !u.compare &&
      !u.edit &&
      !recs.length &&
      !itinerary)
  ) {
    const local = [
      ...new Map(
        [
          ...(target ? [target] : []),
          ...named,
          ...previously,
          ...(await ranked(db, { saved, limit: 3 })).map((r) => r.place),
        ].map((p) => [p.id, p]),
      ).values(),
    ].slice(0, 8);
    const base = createGuideAnswer({ ...input, destinationId: target?.id }, local);
    if (flags.has("season") && target && !/today|tonight|forecast|weather/.test(q)) {
      notes.push(target.name + " · " + target.season + ". " + target.tip);
      cite(target);
      topic ||= "season";
    } else if (base.text) {
      notes.push(base.text);
      base.places.forEach((p) => cited.set(p.id, p));
      topic ||= base.topic;
    }
  }
  const references = [...cited.values()].slice(0, 10);
  const focusId =
    itinerary?.base.id || named[0]?.id || u.origin?.id || references[0]?.id || target?.id || null;
  const answer = {
    mode,
    text: notes.join("\n\n"),
    topic,
    destinationId: focusId,
    places: references,
    links,
    suggestions: itinerary
      ? ["Replace the second destination", "Make the itinerary cheaper", "Show my itinerary"]
      : u.compare
        ? ["Which is better for a weekend trip?", "Compare access for a family"]
        : ["What’s nearby?", "Plan two days there", "Find nearby stays"],
    intents: u.tags,
    recommendations: recs,
    comparison,
    itinerary,
    revision,
    notice,
    ...extras,
    fixedFacts: Boolean(
      itinerary ||
        u.edit ||
        u.compare ||
        recs.length ||
        extras.route ||
        extras.lodging ||
        extras.budget ||
        links.length ||
        flags.has("season") ||
        /live|current|price|availability|book|ticket|forecast/i.test(q),
    ),
  };
  let result = answer;
  if (!itinerary && !editFailed) {
    const evidence = (
      await Promise.all(references.map(async (p) => await getDestination(db, p.id)))
    )
      .filter(Boolean)
      .slice(0, 6);
    result = await replyToChat(input, evidence, { baseAnswer: answer, env, fetcher, reserve });
  }
  if (!editFailed) {
    const nextIds = [
      ...new Set([
        ...(u.compare ? named.map((p) => p.id) : []),
        ...(focusId ? [focusId] : []),
        ...references.map((p) => p.id),
        ...previously.map((p) => p.id),
      ]),
    ].slice(0, 8);
    await remember(db, owner, {
      pendingOrigin: false,
      preferences: {
        ...memorized,
        ...(itinerary
          ? {
              days: itinerary.days,
              partySize: itinerary.partySize,
              budgetINR: itinerary.budgetINR,
              originId: itinerary.overview.startingLocation?.id || memorized.originId,
            }
          : {}),
      },
      lastPlaces: nextIds,
      lastTopic: topic,
      ...(comparison.length ? { lastComparison: comparison.map((p) => p.id) } : {}),
      lastMapId: input.destinationId || null,
    });
  }
  return result;
}
