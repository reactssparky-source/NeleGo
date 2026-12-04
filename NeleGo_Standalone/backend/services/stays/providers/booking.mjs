/** Booking.com Demand API 3.2. Enable only for the use your agreement permits.
 * Property copy comes from OSM; provider IDs or strict name+position matches join rates.
 * See docs/STAYS_API.md for connecting the wider licensed comparison feed.
 */
import { safeWebsite, distanceKm, normalName } from "../service.mjs";
export async function searchBooking(search, mapProperties, env, fetcher, now) {
  if (
    !env.BOOKING_API_TOKEN ||
    !env.BOOKING_AFFILIATE_ID ||
    env.BOOKING_COMPARISON_APPROVED !== "true"
  )
    return { status: "not_connected", properties: [] };
  if (!mapProperties.length) return { status: "ok", properties: [] };
  try {
    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.BOOKING_API_TOKEN}`,
      "X-Affiliate-Id": String(env.BOOKING_AFFILIATE_ID),
    };
    const response = await fetcher("https://demandapi.booking.com/3.2/accommodations/search", {
      method: "POST",
      headers,
      body: JSON.stringify({
        coordinates: { latitude: search.lat, longitude: search.lng, radius: search.radius },
        booker: { country: "in", platform: "desktop" },
        checkin: search.checkin,
        checkout: search.checkout,
        guests: { number_of_adults: search.adults, number_of_rooms: search.rooms },
        currency: "INR",
        extras: ["products", "extra_charges"],
        rows: 40,
        sort: { by: "distance", direction: "ascending" },
      }),
      signal: AbortSignal.timeout(12_000),
      redirect: "error",
    });
    if (!response.ok) throw new Error("Booking request failed");
    const data = await response.json();
    if (!Array.isArray(data.data)) throw new Error("Invalid Booking response");
    if (!data.data.length) return { status: "ok", properties: [] };
    const detailsResponse = await fetcher(
      "https://demandapi.booking.com/3.2/accommodations/details",
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          accommodations: data.data.map((p) => p.id).slice(0, 40),
          languages: ["en-gb"],
          extras: [],
        }),
        signal: AbortSignal.timeout(10_000),
        redirect: "error",
      },
    );
    if (!detailsResponse.ok) throw new Error("Property matching unavailable");
    const details = await detailsResponse.json();
    if (!Array.isArray(details.data)) throw new Error("Invalid property response");
    const properties = [];
    for (const result of data.data) {
      const detail = details.data.find((d) => d.id === result.id),
        coords = detail?.location?.coordinates;
      const name =
        typeof detail?.name === "object"
          ? detail.name["en-gb"] || detail.name["en-us"]
          : detail?.name;
      const matches = mapProperties.filter(
        (p) =>
          p.bookingId === result.id ||
          (typeof name === "string" &&
            coords &&
            normalName(name).length >= 6 &&
            normalName(name) === normalName(p.name) &&
            distanceKm(p.coordinates, [coords.latitude, coords.longitude]) < 0.15),
      );
      const property = matches.length === 1 ? matches[0] : null,
        total = result.price?.total?.booker_currency;
      const url = safeWebsite(result.url, "booking.com");
      if (
        !property ||
        !url ||
        result.currency?.booker !== "INR" ||
        typeof total !== "number" ||
        !Number.isFinite(total) ||
        total <= 0
      )
        continue;
      const products = result.products || [],
        policy = products[0]?.policies;
      const charges = result.price?.extra_charges;
      const conditional = charges?.conditional?.length;
      const score = detail?.rating?.review_score,
        count = detail?.rating?.number_of_reviews;
      const rating =
        env.BOOKING_REVIEW_SCORES_APPROVED === "true" &&
        typeof score === "number" &&
        score >= 0 &&
        score <= 10 &&
        Number.isInteger(count) &&
        count >= 0
          ? { score, scale: 10, count }
          : null;
      properties.push({
        ...property,
        offers: [
          {
            provider: "booking",
            total,
            currency: "INR",
            taxes: conditional ? "extra" : charges ? "included" : "unknown",
            rating,
            url,
            checkedAt: new Date(now).toISOString(),
            room: `${search.rooms} room${search.rooms > 1 ? "s" : ""} · details on Booking.com`,
            cancellation:
              policy?.cancellation?.type === "free_cancellation"
                ? `Free cancellation${policy.cancellation.free_cancellation_until ? ` until ${policy.cancellation.free_cancellation_until}` : ""}`
                : policy?.cancellation?.type === "non_refundable"
                  ? "Non-refundable"
                  : "Check cancellation terms",
            meals: policy?.meal_plan?.plan === "no_plan" ? "Meals not included" : "Check meal plan",
          },
        ],
      });
    }
    return { status: "ok", properties };
  } catch {
    return { status: "error", properties: [] };
  }
}
