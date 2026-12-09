import { tr } from "../../i18n";
type Place = {
  id: string;
  name: string;
  district: string;
  category: string;
  intro: string;
  history: string;
  access: string;
  duration: string;
  season: string;
  nearby: string[];
  reasons?: string[];
  accommodation?: string[];
  straightLineKm?: number | null;
};
type Offer = {
  provider: string;
  total: number;
  url: string;
  taxes: string;
  rating: { score: number; scale: number; count: number } | null;
};
type Property = {
  id: string;
  name: string;
  kind: string;
  facilities: string[];
  address: string;
  website: string | null;
  contact: string | null;
  source: string;
  phone: string | null;
  offers: Offer[];
};
type Day = {
  optionalStops?: { name: string; source: string }[];
  day: number;
  date: string | null;
  activities: { morning: string; afternoon: string; evening: string };
  accommodationArea: string;
  accommodation: { id: string; name: string; source: string }[];
  legs: {
    from: string;
    to: string;
    roadDistanceKm: number | null;
    drivingMinutes: number | null;
    straightLineKm: number;
  }[];
};
export type TravelDetail = {
  recommendations?: Place[];
  comparison?: Place[];
  lodging?: { properties: Property[] };
  itinerary?: {
    overview: {
      title: string;
      startingLocation: { name: string } | null;
      travellers: number;
      interests: string[];
    };
    schedule: Day[];
    travelTip: string;
    transportNote: string;
  } | null;
};
export function TravelDetails({
  answer,
  onMap,
}: {
  answer: TravelDetail;
  onMap: (id: string) => void;
}) {
  const list = answer.comparison?.length ? answer.comparison : answer.recommendations || [];
  return (
    <div className="travel-details">
      {list.length > 0 && (
        <details>
          <summary>
            {answer.comparison?.length ? "Compare the guides" : "Why these places?"}
          </summary>
          {list.map((p) => (
            <article key={p.id}>
              <h4>
                {p.name} · {p.district}
              </h4>
              <p>
                {p.category} · {p.duration} · {p.season}
              </p>
              <p>{p.intro}</p>
              {p.reasons?.length && <p>{p.reasons.join(" ")}</p>}
              {answer.comparison?.length ? (
                <>
                  <p>{p.history}</p>
                  <p>{p.access}</p>
                  <p>Directory stays · {p.accommodation?.join(", ") || "No nearby listing"}</p>
                </>
              ) : null}
              <p>Nearby · {p.nearby.join(", ") || "No additional recorded stops"}</p>
              <button onClick={() => onMap(p.id)}>Show on map</button>
            </article>
          ))}
        </details>
      )}
      {answer.lodging?.properties.length ? (
        <details>
          <summary>Property details and booking links</summary>
          {answer.lodging.properties.map((p) => (
            <article key={p.id}>
              <h4>{p.name}</h4>
              <p>
                {p.kind} · {p.address}
              </p>
              {p.facilities.length > 0 && <p>{p.facilities.join(" · ")}</p>}
              {p.phone && (
                <p>
                  {tr("Phone ·")} {p.phone}
                </p>
              )}
              <a href={p.website || p.source} target="_blank" rel="noreferrer">
                Property listing ↗
              </a>
              {p.offers.map((o) => (
                <p key={o.provider}>
                  <a href={o.url} rel="noreferrer" target="_blank">
                    {o.provider} · ₹{o.total.toLocaleString("en-IN")} total ↗
                  </a>{" "}
                  · taxes {o.taxes}
                  {o.rating
                    ? " · " +
                      o.rating.score +
                      "/" +
                      o.rating.scale +
                      " from " +
                      o.rating.count +
                      " ratings"
                    : ""}
                </p>
              ))}
            </article>
          ))}
        </details>
      ) : null}
      {answer.itinerary && (
        <details>
          <summary>Day-by-day activities and travel details</summary>
          <h4>{answer.itinerary.overview.title}</h4>
          <p>
            {answer.itinerary.overview.startingLocation?.name || "Start at the first stop"} ·{" "}
            {answer.itinerary.overview.travellers} traveller(s)
          </p>
          {answer.itinerary.schedule.map((d) => (
            <article key={d.day}>
              <h4>
                {" "}
                {tr("Day")} {d.day}
                {d.date ? " · " + d.date : ""}
              </h4>
              {Object.entries(d.activities).map(([k, v]) => (
                <p key={k}>
                  <b>{k[0].toUpperCase() + k.slice(1)}</b> · {v}
                </p>
              ))}
              {d.legs.map((l) => (
                <p key={l.from + l.to}>
                  {l.from} → {l.to} ·{" "}
                  {l.roadDistanceKm !== null
                    ? l.roadDistanceKm.toFixed(1) +
                      " km by road, about " +
                      Math.ceil(l.drivingMinutes!) +
                      " min by car"
                    : l.straightLineKm.toFixed(1) + " km straight-line; road estimate unavailable"}
                </p>
              ))}
              {d.optionalStops?.map((s) => (
                <p key={s.name}>
                  Optional ·{" "}
                  <a href={s.source} target="_blank" rel="noreferrer">
                    {s.name}
                  </a>
                </p>
              ))}
              <p>Stay area · {d.accommodationArea}</p>
              {d.accommodation.map((s) => (
                <a key={s.id} href={s.source} target="_blank" rel="noreferrer">
                  {s.name} ↗{" "}
                </a>
              ))}
            </article>
          ))}
          <p>{answer.itinerary.travelTip}</p>
          <p>{answer.itinerary.transportNote}</p>
        </details>
      )}
    </div>
  );
}
