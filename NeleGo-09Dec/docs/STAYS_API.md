# Nearby stays and winter atmosphere

The map-linked accommodation finder combines an operator directory, OSM listings and approved dated provider offers. The directory includes hotels, resorts and a homestay. Price filters apply to verified INR totals for the entire stay.

## What works without partner accounts

- A subtle, animated mist layer, cool green glass and a warm coffee accent. No snowfall.
- A **Winter mood** switch. It remembers this browser's choice and respects reduced motion. The initial seasonal setting is on in November–February.
- Select one of the 63 map stops, or return to All Karnataka to pick a custom point or choose **Find stays in this area**.
- Nearby hotels, guest rooms, hostels, homestays and named PGs from the local PostGIS directory and live OpenStreetMap Overpass queries, with distance and numbered pins. Filters affect both the map and list.
- Travel dates, adults, rooms and 5/10/20/50 km radii.
- A single property panel with Booking.com, MakeMyTrip, Airbnb and Goibibo actions. Booking.com and Airbnb links carry search details; MakeMyTrip and Goibibo open their hotel search pages. **Copy name** helps transfer the selected property.
- Graceful handling of empty areas and map/provider outages. The destination guides keep working.

**No booking-provider accounts or keys are bundled. Live room prices and guest ratings are unconnected by default.** The interface says this explicitly. Map listings do not prove availability, and PG coverage is incomplete. PG names/tags are discovery hints, not verified tenancy classifications.

## How the directory works

The project includes 9 operator-sourced records and 1,898 map records from a Karnataka OpenStreetMap snapshot dated 3 December 2026. Each map listing has a source link. The snapshot contains no room prices, availability or guest review scores. It excludes obvious campus housing, private access and food-only venues through tag and name filters. Community records can still be incorrect or outdated.

The attraction card calls `GET /api/nearby?lat=15.34227&lng=76.47575&kind=stay&radiusKm=50&limit=3`. It shows matches in the selected range first. If fewer than three listings are in range, a wider range is explicitly labelled. A shared stay is suggested when the stay and both sites are all within 20 km of each other in a straight line. See [the visitor walkthrough](HERITAGE.md) for directions and coverage. The full search calls `/api/stays` with `catalogOnly=true` for a quick local result and requests live data separately. Live properties with the same OpenStreetMap ID refresh the local preview in the response. The full list returns up to 80 nearest matches, with eight pins shown initially. Directory and map names alone never confirm prices.

To refresh the snapshot, keep OSM attribution and object IDs, validate the new rows, and add a new versioned catalog release. Changing the JSON by itself does not re-seed an existing database. The data download is available at `/api/data/osm-stays.json`.

## Code map

| Purpose                                         | File                                                |
| ----------------------------------------------- | --------------------------------------------------- |
| Seasonal preference and switch                  | `frontend/src/components/WinterTouch.tsx`           |
| Winter and stays styles                         | `frontend/src/styles/winter-stays.css`              |
| Connected map and stays state                   | `frontend/src/components/MapJourney.tsx`            |
| Numbered accommodation pins                     | `frontend/src/components/KarnatakaMap.tsx`          |
| Dates, filters and comparison panel             | `frontend/src/components/stays/StaysExplorer.tsx`   |
| Browser API requests                            | `frontend/src/components/stays/useStays.ts`         |
| Express endpoint                                | `backend/routes/stays.mjs`                          |
| Map discovery, validation and property matching | `backend/services/stays/service.mjs`                |
| Booking.com Demand 3.2 adapter                  | `backend/services/stays/providers/booking.mjs`      |
| Licensed multi-provider feed adapter            | `backend/services/stays/providers/partner-feed.mjs` |
| Contract and integration tests                  | `tests/stays.test.mjs`                              |

## Read-only API

`GET /api/stays?lat=15.335&lng=76.46&radius=10&checkin=YYYY-MM-DD&checkout=YYYY-MM-DD&adults=2&rooms=1&label=Hampi`

- Choose real future dates. Check-in can be today in India, through one year ahead; stays are 1–30 nights.
- 1–8 adults, 1–4 rooms, at least one adult per room. This first version searches adults only.
- Locations are bounded to Karnataka and its immediate surroundings. Radius must be 5, 10, 20 or 50 km.
- The response contains `search`, `properties`, `providers`, `map`, `checkedAt` and `warnings`.
- Each property contains its source, coordinates, straight-line distance, category, and zero or more live `offers`.
- A provider status is `ok`, `not_connected` or `error`. `ok` can legitimately return no offers.
- Live public OSM catalogue data is cached (10 minutes, at most 80 searches per server instance). A previous map catalogue may be shown for up to 24 hours after an outage, explicitly marked as previous data. No price or availability response is cached.
- OSM requests are bounded, deduplicated in flight and limited to four simultaneous searches per server instance. For a large public launch, provision a commercial/self-hosted Overpass service and account-wide rate limits; the current instance-local limits suit this private project.

## Connecting real provider prices

Copy `.env.example` to `.env` in the project root, then restart `npm.cmd run dev`. The backend reads `.env`; these values are never imported by Vite. `.env` is ignored by Git. Keep keys server-side and do not give them a `VITE_` prefix.

### Booking.com

The included adapter targets the official Demand API 3.2 search/details endpoints. Set:

```dotenv
BOOKING_API_TOKEN=your_partner_token
BOOKING_AFFILIATE_ID=your_affiliate_id
BOOKING_COMPARISON_APPROVED=true
BOOKING_REVIEW_SCORES_APPROVED=false
```

Enable these only when your partner agreement permits this use. Booking.com requires managed affiliate access. Confirm price-comparison and content permissions with the provider. Review scores remain hidden unless your agreement also permits their display and you enable the last flag.

The adapter searches with the chosen dates, adults, rooms and INR; retrieves property identifiers for matching; and attaches prices only to a unique mapped OSM property. An explicit `ref:bookingcom` ID, or an exact normalised name within 150 metres, supplies the match. Ambiguous or unmapped inventory is not merged. OSM supplies the displayed property name/address; no Booking.com descriptions or photos are copied. Guest rating scales are preserved, and missing scores stay absent. API inventory can differ from the consumer website.

This adapter has contract tests against official response structures. **It has not been authenticated against a live partner account because no credentials were provided.** Test it with your approved account before making live-price claims.

### MakeMyTrip, Goibibo, Airbnb and other licensed inventory

These consumer websites do not provide a universal anonymous price-comparison endpoint. Airbnb access is program-specific; Go-MMT property/channel-manager accounts are not automatically consumer metasearch accounts. Website scraping and private/undocumented endpoints are not used.

If you have an approved provider integration or a licensed multi-provider aggregator, implement a small server that translates its API into the contract below, then set:

```dotenv
STAYS_FEED_URL=https://your-approved-feed.example/nelego/search
STAYS_FEED_TOKEN=your_server_token
STAYS_FEED_APPROVED=true
```

The URL is fixed in server configuration; visitors cannot change it. HTTPS is required and redirects are rejected. This bridge is an adapter contract, **not a claim that an aggregator account or any of the named platforms is connected**. Acquire the relevant licenses/API access first.

The bridge receives a POST JSON body:

```json
{
  "lat": 15.335,
  "lng": 76.46,
  "radius": 10,
  "checkin": "YYYY-MM-DD",
  "checkout": "YYYY-MM-DD",
  "nights": 2,
  "adults": 2,
  "rooms": 1,
  "currency": "INR",
  "label": "Hampi"
}
```

Return JSON with:

| Field                                 | Requirement                                                                                                                                                     |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search`                              | Echo the request criteria exactly. Dates, occupancy, coordinates, radius and currency are checked.                                                              |
| `providers`                           | Array of `{ "id": "booking", "status": "ok" }`. IDs: `booking`, `makemytrip`, `airbnb`, `goibibo`. Use `error` for failures.                                    |
| `properties`                          | Array of independent property objects with `id`, `name`, `coordinates: [latitude, longitude]`, `kind`, `address`, optional `osmId` and `website`, and `offers`. |
| Property `kind`                       | `hotel`, `homestay`, `rooms` or `pg`.                                                                                                                           |
| Property `osmId`                      | Optional verified ID, such as `node/12345`. Do not guess it.                                                                                                    |
| Offer `provider`                      | One of the four IDs, marked `ok` above.                                                                                                                         |
| Offer `total`                         | Positive numeric INR total for **all rooms, all adults and the entire stay**; never a nightly or per-person rate.                                               |
| Offer `currency`                      | `INR`; other currencies are rejected rather than silently converted.                                                                                            |
| Offer `taxes`                         | `included`, `extra` or `unknown`. Do not claim tax inclusion unless the provider confirms it.                                                                   |
| Offer `url`                           | HTTP(S) booking link on that provider's actual domain.                                                                                                          |
| Offer `checkedAt`                     | ISO timestamp, at most five minutes old. No old-price cache.                                                                                                    |
| Offer `room`, `cancellation`, `meals` | Plain-text details of the returned rate.                                                                                                                        |
| Offer `rating`                        | Optional `{ "score": 8.6, "scale": 10, "count": 123 }`. Scale must be 5 or 10; this is a guest review score, not hotel stars.                                   |

The client does not crown a cheapest winner across unlike rooms or cancellation terms. It displays individual estimated totals and policies. The provider confirms the final price and handles booking/payment.

## Hosted Sites version

The hosted Site uses the same service modules in `lib/stays/` and `app/api/stays/route.ts` instead of Express. Set hosted runtime secrets through Sites environment-variable settings; your local `.env` does not sync them automatically. Preserve the existing Site's access policy. This export remains a standalone VS Code project; it does not require Cloudflare or Sites to run locally.

## References

- [OpenStreetMap Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API)
- [Booking.com prerequisites](https://developers.booking.com/demand/docs/getting-started/prerequisites)
- [Booking.com search v3.2](https://developers.booking.com/demand/docs/accommodations/search-for-available-properties)
- [Booking.com accommodation details](https://developers.booking.com/demand/docs/accommodations/look-accommodation-details)
- [Booking.com pricing](https://developers.booking.com/demand/docs/accommodations/prices-accommodations)
- [Booking.com permitted use](https://legacy.developers.booking.com/api/commercial/index.html?page_url=permitted-use)
- [Airbnb API terms](https://www.airbnb.com/help/article/3418)
- [Go-MMT partner help](https://partners.go-mmt.com/support/solutions/folders/81000143618)
- [Karnataka Tourism seasons](https://karnatakatourism.org/en/weather-and-best-time/)
