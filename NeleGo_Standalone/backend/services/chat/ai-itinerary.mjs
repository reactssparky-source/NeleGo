import { requestGroq } from "./groq-client.mjs";
export async function arrangeTrip(plan, preferences, options) {
  const candidates = plan.candidates;
  const slots = await requestGroq(
    "You are a Karnataka trip planner. Arrange the supplied stops into the requested number of days. Use group size, pace, interests, locations, budget target and traveller preferences. Return only JSON with a dayStops array containing an array of stop keys for each day. First day begins with s0. Use at most two stops per day, or one for a slow pace. Never repeat a key. A day with a specified district can contain only stops from that district. Leave later days free when evidence runs out. Do not invent places, journey durations, prices or bookings.",
    {
      base: plan.base.name,
      days: plan.days,
      partySize: plan.partySize,
      budgetINR: plan.budgetINR,
      interests: plan.interests,
      pace: plan.pace,
      preferences,
      districtOrder: plan.districtOrder,
      dayDistricts: plan.schedule.map((d) => d.districtId || null),
      stops: candidates.map((s, i) => ({
        key: "s" + i,
        name: s.name,
        coordinates: s.coordinates,
        district: s.districtId || null,
        note: s.note,
      })),
    },
    { ...options, tokens: 1800 },
  );
  const days = slots?.dayStops,
    seen = new Set();
  const allowed = new Map(candidates.map((s, i) => ["s" + i, s]));
  if (
    !Array.isArray(days) ||
    days.length !== plan.days ||
    !Array.isArray(days[0]) ||
    days[0][0] !== "s0"
  )
    throw Error("Invalid itinerary");
  const schedule = days.map((keys, i) => {
    if (!Array.isArray(keys) || keys.length > (plan.pace === "slow" ? 1 : 2))
      throw Error("Invalid daily stops");
    const stops = keys.map((key) => {
      if (!allowed.has(key) || seen.has(key)) throw Error("Unverified stop");
      if (
        plan.schedule[i].districtId &&
        allowed.get(key).districtId !== plan.schedule[i].districtId
      )
        throw Error("Wrong district day");
      seen.add(key);
      return allowed.get(key);
    });
    return {
      ...plan.schedule[i],
      stops,
      note: stops.length
        ? "Confirm access and transport with the linked visitor guides."
        : "Flexible day at your base.",
    };
  });
  if (seen.size < Math.min(plan.days, candidates.length)) throw Error("Incomplete itinerary");
  return { ...plan, mode: "groq", schedule };
}
export function describePlan(plan) {
  return (
    "Base yourself in " +
    plan.base.name +
    ".\n" +
    plan.schedule
      .map(
        (d) =>
          "Day " +
          d.day +
          " · " +
          (d.stops.length ? d.stops.map((s) => s.name).join(" → ") : "Flexible day at base") +
          (d.optionalStops?.length
            ? " · Optional: " + d.optionalStops.map((s) => s.name).join(", ")
            : "") +
          (d.budgetTargetINR !== null
            ? " · target ₹" + d.budgetTargetINR.toLocaleString("en-IN")
            : ""),
      )
      .join("\n") +
    (plan.budgetINR ? "\n\n" + plan.pricingNote : "") +
    "\nSuggested season: " +
    plan.season +
    "."
  );
}
