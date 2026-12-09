import { tr, kn } from "../../i18n";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowUpRight,
  BedDouble,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from "lucide-react";
import type { Stay, StayKind, StaySearch, StaySpot } from "./types";
import { indiaDate, useStays } from "./useStays";
import { kmBetween, type RouteChoice } from "../RoutePlanner";
import type { MapSite } from "../../data/mapSites";
import ProviderLogo from "./ProviderLogo";

const kinds: { id: StayKind | "all"; label: string }[] = [
  { id: "all", label: "All stays" },
  { id: "resort", label: "Resorts" },
  { id: "hotel", label: "Hotels" },
  { id: "homestay", label: "Homestays" },
  { id: "rooms", label: "Rooms & hostels" },
  { id: "pg", label: "PGs" },
];
const providers = [
  { id: "booking", name: "Booking.com", home: "https://www.booking.com/" },
  { id: "makemytrip", name: "MakeMyTrip", home: "https://www.makemytrip.com/hotels/" },
  { id: "airbnb", name: "Airbnb", home: "https://www.airbnb.com/" },
  { id: "goibibo", name: "Goibibo", home: "https://www.goibibo.com/hotels/" },
];
const money = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(v);
const kindLabel = (v: StayKind) =>
  ({
    resort: "Resort",
    hotel: "Hotel",
    homestay: "Homestay",
    rooms: "Rooms / hostel",
    pg: "Paying guest",
  })[v];
export function providerSearch(id: string, label: string, criteria: StaySearch) {
  if (id === "booking")
    return `https://www.booking.com/searchresults.html?${new URLSearchParams({ ss: `${label}, Karnataka, India`, checkin: criteria.checkin, checkout: criteria.checkout, group_adults: String(criteria.adults), no_rooms: String(criteria.rooms), selected_currency: "INR" })}`;
  if (id === "airbnb")
    return `https://www.airbnb.com/s/${encodeURIComponent(label + ", Karnataka, India")}/homes?${new URLSearchParams({ checkin: criteria.checkin, checkout: criteria.checkout, adults: String(criteria.adults), currency: "INR" })}`;
  return providers.find((p) => p.id === id)?.home || "https://www.openstreetmap.org/";
}
type Model = ReturnType<typeof useStays>;
export default function StaysExplorer({
  onRoute,
  sites,
  limit,
  onMore,
  spot,
  model,
  selectedId,
  onSelect,
  onReset,
  customSpot,
  filter,
  setFilter,
}: {
  spot: StaySpot;
  onRoute: (c: RouteChoice) => void;
  sites: MapSite[];
  limit: number;
  onMore: () => void;
  model: Model;
  selectedId: string | null;
  onSelect: (stay: Stay) => void;
  onReset: () => void;
  customSpot: boolean;
  filter: StayKind | "all";
  setFilter: (kind: StayKind | "all") => void;
}) {
  const { data, loading, error, criteria, setCriteria, retry } = model;
  const [draft, setDraft] = useState(criteria),
    [copied, setCopied] = useState(false);
  useEffect(() => setDraft(criteria), [criteria]);
  const [formError, setFormError] = useState("");
  useEffect(() => {
    setCopied(false);
  }, [selectedId]);
  const visible = (data?.properties || []).filter((p) => filter === "all" || p.kind === filter);
  const selected = visible.find((p) => p.id === selectedId) || visible[0];
  const start = { name: spot.label, coordinates: spot.coordinates };
  const alsoNear =
    selected && selected.distanceKm <= 20
      ? sites
          .filter((s) => {
            const d = kmBetween(start, s);
            return d > 0.05 && d <= 20 && kmBetween(s, selected) <= 20;
          })
          .sort((a, b) => kmBetween(a, selected) - kmBetween(b, selected))
      : [];
  const label = selected?.name || spot.label;
  const connected = data?.providers.filter((p) => p.status === "ok").length || 0;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.checkout <= draft.checkin) {
      setFormError("Check-out needs to be after check-in.");
      return;
    }
    if (draft.rooms > draft.adults) {
      setFormError("Choose at least one adult for each room.");
      return;
    }
    if (draft.minPrice && draft.maxPrice && Number(draft.minPrice) > Number(draft.maxPrice)) {
      setFormError("Minimum price must be at most the maximum.");
      return;
    }
    setFormError("");
    setCriteria({ ...draft });
  }
  async function copySearch() {
    try {
      await navigator.clipboard.writeText(`${label}, ${spot.label}, Karnataka`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <section className="stays-section" id="stays" aria-labelledby="stays-title">
      <div className="stays-heading">
        <div>
          <span className="eyebrow">
            <BedDouble size={15} /> {tr("A GOOD PLACE TO CALL IT A DAY")}{" "}
          </span>
          <h2 id="stays-title" tabIndex={-1}>
            {" "}
            {tr("Stay a little")} <em>{tr("closer.")}</em>
          </h2>
          <p>{tr("Small homestays. A room with a view. Somewhere that feels right.")}</p>
        </div>
        <a className="stays-map-link" href="#map">
          {" "}
          {tr("Back to the map")} <MapPin size={15} />
        </a>
      </div>
      <div className="stays-workspace">
        <div className="stays-location">
          <span className="stays-location-icon">
            <MapPin size={20} />
          </span>
          <div>
            <small>{tr("LOOKING AROUND")}</small>
            <strong>{tr(spot.label)}</strong>
            <span>
              {spot.coordinates[0].toFixed(4)}° N · {spot.coordinates[1].toFixed(4)}° E
            </span>
          </div>
          {customSpot && (
            <button className="stays-reset" onClick={onReset}>
              {" "}
              {tr("Use destination")} <X size={13} />
            </button>
          )}
          <p>
            {" "}
            {tr("Select a destination or tap a point on the map.")} <br />{" "}
            {tr("Nearby listings appear as numbered pins.")}{" "}
          </p>
        </div>
        <form className="stays-form" onSubmit={submit}>
          <label>
            {" "}
            {tr("Check-in")}{" "}
            <input
              type="date"
              required
              min={indiaDate()}
              value={draft.checkin}
              onChange={(e) => setDraft((d) => ({ ...d, checkin: e.target.value }))}
            />
          </label>
          <label>
            {" "}
            {tr("Check-out")}{" "}
            <input
              type="date"
              required
              min={draft.checkin || indiaDate(1)}
              value={draft.checkout}
              onChange={(e) => setDraft((d) => ({ ...d, checkout: e.target.value }))}
            />
          </label>
          <label>
            {" "}
            {tr("Adults")}{" "}
            <select
              value={draft.adults}
              onChange={(e) => setDraft((d) => ({ ...d, adults: Number(e.target.value) }))}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n} {tr("adult")}
                  {n > 1 && !kn ? "s" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            {" "}
            {tr("Rooms")}{" "}
            <select
              value={draft.rooms}
              onChange={(e) => setDraft((d) => ({ ...d, rooms: Number(e.target.value) }))}
            >
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n} {tr("room")}
                  {n > 1 && !kn ? "s" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            {" "}
            {tr("Within")}{" "}
            <select
              value={draft.radius}
              onChange={(e) => setDraft((d) => ({ ...d, radius: Number(e.target.value) }))}
            >
              {[5, 10, 20, 50].map((n) => (
                <option key={n} value={n}>
                  {n} {tr("km")}{" "}
                </option>
              ))}
            </select>
          </label>
          <label>
            {" "}
            {tr("Min. total ₹")}{" "}
            <input
              type="number"
              min="0"
              max="999999999"
              placeholder={tr("Any")}
              value={draft.minPrice || ""}
              onChange={(e) => setDraft({ ...draft, minPrice: e.target.value })}
            />
          </label>
          <label>
            {" "}
            {tr("Max. total ₹")}{" "}
            <input
              type="number"
              min="0"
              max="999999999"
              placeholder={tr("Any")}
              value={draft.maxPrice || ""}
              onChange={(e) => setDraft({ ...draft, maxPrice: e.target.value })}
            />
          </label>
          <button type="submit" className="stays-find" disabled={loading}>
            <Search size={16} />
            {loading ? tr("Finding stays…") : tr("Find stays")}
          </button>
        </form>
        {formError && (
          <p role="alert" className="stays-error">
            {formError}
          </p>
        )}
        <div className="stays-toolbar">
          <div className="stays-filters" aria-label={tr("Filter accommodation type")}>
            <SlidersHorizontal size={15} />
            {kinds.map((k) => (
              <button
                key={k.id}
                onClick={() => setFilter(k.id)}
                aria-pressed={filter === k.id}
                className={filter === k.id ? "active" : ""}
              >
                {tr(k.label)}
              </button>
            ))}
          </div>
          <span>{tr("Nearest first · straight-line distance")}</span>
        </div>
        <div className="stays-live-note">
          <span className={connected ? "connected-dot" : "pending-dot"} />
          <p>
            {connected
              ? `${connected} live price connection${connected > 1 && !kn ? "s" : ""}. Compare returned offers below.`
              : loading
                ? tr("Checking live providers for the selected dates…")
                : tr(
                    "No verified live prices or ratings were returned. Check the providers below.",
                  )}
          </p>
          <button
            onClick={retry}
            disabled={loading}
            aria-label={tr("Refresh nearby stays and rates")}
          >
            <RefreshCw size={14} className={loading ? "spin" : ""} />
          </button>
        </div>
        <div aria-live="polite" aria-busy={loading}>
          {error && (
            <div className="stays-empty">
              <BedDouble size={25} />
              <h3>{tr("A little pause in the journey.")}</h3>
              <p>{error}</p>
              <button onClick={retry}>
                {" "}
                {tr("Try again")} <RefreshCw size={14} />
              </button>
            </div>
          )}
          {loading && !data && (
            <div className="stays-loading">
              <span className="stays-loading-mark">
                <BedDouble size={25} />
              </span>
              <div>
                <h3>{tr("Finding a place to settle in.")}</h3>
                <p>
                  {tr("Checking the map around")} {tr(spot.label)}…
                </p>
              </div>
              <div className="stays-skeleton" />
              <div className="stays-skeleton" />
            </div>
          )}
          {!loading &&
            data?.warnings.map((warning, i) => (
              <p className="stays-warning" key={i}>
                {warning}
              </p>
            ))}
        </div>
        {data && (
          <div className={`stays-results ${!visible.length ? "has-no-listings" : ""}`}>
            <div className="stays-list-panel">
              <div className="stays-result-heading">
                <strong>
                  {visible.length
                    ? `${visible.length === 80 ? tr("First 80") : visible.length} nearby stay${visible.length > 1 && !kn ? "s" : ""}`
                    : tr("Make room for a little discovery.")}
                </strong>
                <span>
                  {criteria.radius} {tr("km radius")}
                </span>
              </div>
              {!visible.length ? (
                <div className="stays-empty">
                  <BedDouble size={28} />
                  <h3>
                    {filter === "pg"
                      ? tr("Looking for a longer stay?")
                      : tr("A few good places may be off the map.")}
                  </h3>
                  <p>
                    {criteria.minPrice || criteria.maxPrice
                      ? tr(
                          "Only stays with verified totals can match a price filter. Clear the price range to include unpriced stays.",
                        )
                      : tr(
                          "No matching stays in this area. Try another location or a different type of stay.",
                        )}
                  </p>
                  {criteria.radius < 50 && !criteria.minPrice && !criteria.maxPrice && (
                    <button
                      onClick={() =>
                        setCriteria({ ...criteria, radius: criteria.radius < 20 ? 20 : 50 })
                      }
                    >
                      {" "}
                      {tr("Search within")} {criteria.radius < 20 ? 20 : 50} {tr("km")}{" "}
                      <ArrowUpRight size={15} />
                    </button>
                  )}
                  {filter !== "all" && (
                    <button onClick={() => setFilter("all")}>
                      {" "}
                      {tr("Show all stay types")} <ArrowUpRight size={15} />
                    </button>
                  )}
                </div>
              ) : (
                <div className="stays-list">
                  {visible.slice(0, limit).map((p, index) => (
                    <button
                      key={p.id}
                      onClick={() => onSelect(p)}
                      className={`stay-result ${selected?.id === p.id ? "selected" : ""}`}
                      aria-pressed={selected?.id === p.id}
                    >
                      <span className="stay-number">{index + 1}</span>
                      <span className="stay-result-copy">
                        <small>
                          {kindLabel(p.kind)}{" "}
                          <span>
                            ·{" "}
                            {p.distanceKm < 1
                              ? `${Math.round(p.distanceKm * 1000)} m`
                              : `${p.distanceKm.toFixed(1)} km`}{" "}
                            {tr("away")}{" "}
                          </span>
                        </small>
                        <strong>{p.name}</strong>
                        <span>{p.address || "Mapped near " + spot.label}</span>
                        <em>
                          {p.offers.length
                            ? `${p.offers.length} live offer${p.offers.length > 1 && !kn ? "s" : ""} · compare`
                            : tr("Check prices on booking websites")}
                        </em>
                      </span>
                      <ArrowUpRight size={16} />
                    </button>
                  ))}
                </div>
              )}
              {visible.length > limit && (
                <button className="stays-more" onClick={onMore}>
                  {" "}
                  {tr("Show more nearby stays")} <span>+{Math.min(8, visible.length - limit)}</span>
                </button>
              )}
              {(data.map.collectedAt || data.map.snapshotDate) && (
                <p className="stays-map-credit">
                  <a
                    href="https://www.openstreetmap.org/copyright"
                    target="_blank"
                    rel="noreferrer"
                  >
                    © OpenStreetMap contributors
                  </a>{" "}
                  {data.map.snapshotDate && (
                    <>
                      {" "}
                      {tr("· Local map data from")}{" "}
                      {new Date(data.map.snapshotDate).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </>
                  )}
                  {data.map.collectedAt && (
                    <>
                      {" "}
                      {tr("· Live map checked")}{" "}
                      {new Date(data.map.collectedAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                      })}
                    </>
                  )}{" "}
                  {tr(". Confirm details with the property.")}{" "}
                </p>
              )}
            </div>
            <aside className="stays-compare" aria-label={tr("Compare booking websites")}>
              <span className="eyebrow">{tr("ONE STAY. A FEW WAYS TO FIND IT.")}</span>
              <h3>{label}</h3>
              {selected && (
                <div className="stay-journeys">
                  <button onClick={() => onRoute({ start, end: selected })}>
                    {" "}
                    {tr("Directions to this stay →")}{" "}
                  </button>
                  <button onClick={() => onRoute({ start: selected, end: start })}>
                    {" "}
                    {tr("Return to")} {tr(spot.label)} →
                  </button>
                  {alsoNear.length > 0 && (
                    <details>
                      <summary>{tr("Other sites within 20 km of this stay")}</summary>
                      <small>
                        {" "}
                        {tr(
                          "Straight-line distance. Choose a site to check the road journey.",
                        )}{" "}
                      </small>
                      {alsoNear.map((s) => (
                        <button
                          key={s.guide.id}
                          onClick={() => onRoute({ start: selected, end: s })}
                        >
                          {s.name} · {kmBetween(s, selected).toFixed(1)} {tr("km →")}{" "}
                        </button>
                      ))}
                    </details>
                  )}
                </div>
              )}
              <p className="stays-trip-summary">
                {criteria.checkin} → {criteria.checkout}
                <br />
                {criteria.adults} {tr("adult")}
                {criteria.adults > 1 && !kn ? "s" : ""} · {criteria.rooms} {tr("room")}{" "}
                {criteria.rooms > 1 && !kn ? "s" : ""} · INR ·{" "}
                {data?.search.nights ||
                  Math.round(
                    (Date.parse(criteria.checkout) - Date.parse(criteria.checkin)) / 86_400_000,
                  )}{" "}
                {tr("nights")}{" "}
              </p>
              {(criteria.minPrice || criteria.maxPrice) && (
                <p>
                  {tr("Only fresh offers within the total INR range for your dates are included.")}
                </p>
              )}
              {selected?.facilities?.length ? (
                <p>
                  {tr("Facilities ·")} {selected.facilities.join(" · ")}
                </p>
              ) : null}
              {selected?.phone && (
                <p>
                  {" "}
                  {tr("Phone ·")}{" "}
                  <a href={"tel:" + selected.phone.replace(/[^+0-9]/g, "")}>{selected.phone}</a>
                </p>
              )}
              {selected?.contactUrl && (
                <p>
                  <a href={selected.contactUrl} target="_blank" rel="noreferrer">
                    {" "}
                    {tr("Contact the operator ↗")}{" "}
                  </a>
                </p>
              )}
              <div className="stays-provider-list">
                {providers.map((provider) => {
                  const offer = selected?.offers.find((o) => o.provider === provider.id);
                  const status =
                    data?.providers.find((p) => p.id === provider.id)?.status || "not_connected";
                  return (
                    <div className="stay-provider" key={provider.id}>
                      <div className="stay-provider-name">
                        <ProviderLogo provider={provider.id} />
                        <div>
                          <strong>{provider.name}</strong>
                          <small>
                            {offer?.rating ? (
                              <>
                                <Star size={11} />
                                {offer.rating.score}/{offer.rating.scale} · {offer.rating.count}{" "}
                                {tr("reviews")}{" "}
                              </>
                            ) : (
                              "Rating not available"
                            )}
                          </small>
                        </div>
                      </div>
                      {offer ? (
                        <>
                          <div className="stay-offer-price">
                            <strong>{money(offer.total)}</strong>
                            <span>{tr("estimated total · whole stay")}</span>
                            <small>
                              {offer.taxes === "included"
                                ? tr("Includes returned taxes & fees")
                                : offer.taxes === "extra"
                                  ? "Additional / conditional charges may apply"
                                  : tr("Tax & fee inclusion not confirmed")}
                            </small>
                          </div>
                          <div className="stay-offer-details">
                            {offer.room}
                            <br />
                            {offer.cancellation} · {offer.meals}
                            <small>
                              {" "}
                              {tr("Checked")}{" "}
                              {new Date(offer.checkedAt).toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </small>
                          </div>
                          <a
                            href={offer.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="stay-provider-link"
                          >
                            {" "}
                            {tr("View offer")} <ExternalLink size={13} />
                          </a>
                        </>
                      ) : (
                        <a
                          href={providerSearch(provider.id, label, criteria)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="stay-provider-link"
                          title={
                            ["makemytrip", "goibibo"].includes(provider.id)
                              ? `Opens ${provider.name}. Search for ${label} and enter your dates there.`
                              : `Search ${provider.name}; confirm dates and availability there.`
                          }
                        >
                          {status === "error"
                            ? tr("Retry on website")
                            : status === "ok"
                              ? tr("Check availability")
                              : tr("Check price")}
                          <ArrowUpRight size={14} />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="stays-copy">
                <span>
                  {" "}
                  {tr(
                    "For MakeMyTrip & Goibibo, enter this place and your dates on their website.",
                  )}{" "}
                </span>
                <button onClick={copySearch} aria-label={tr("Copy stay search name")}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}{" "}
                  {copied ? tr("Copied") : tr("Copy name")}
                </button>
              </div>
              {selected && (
                <div className="stay-source-links">
                  <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">
                    {selected.source === "OpenStreetMap"
                      ? tr("View map listing")
                      : tr("Property listing")}{" "}
                    <ArrowUpRight size={13} />
                  </a>
                  {selected.website && (
                    <a href={selected.website} target="_blank" rel="noopener noreferrer">
                      {" "}
                      {tr("Property website")} <ArrowUpRight size={13} />
                    </a>
                  )}
                </div>
              )}
            </aside>
          </div>
        )}
        <details className="stays-explanation">
          <summary>{tr("A little clarity before you book")}</summary>
          <p>
            {" "}
            {tr(
              "Map listings do not confirm that rooms are available. Live quotes, when connected, use the same dates, adults, rooms and currency. Room types, meals and cancellation terms can differ. Ratings keep each website’s original scale; a hotel’s star category is not a guest rating. Check the final price and terms with the booking website. PG listings are identified from map names and tags; ask the property about monthly rent, deposits and suitability.",
            )}{" "}
          </p>
          <p>
            {" "}
            {tr(
              "Booking.com, MakeMyTrip, Airbnb and Goibibo are independent services. No booking is made by NeleGo.",
            )}{" "}
          </p>
        </details>
      </div>
    </section>
  );
}
