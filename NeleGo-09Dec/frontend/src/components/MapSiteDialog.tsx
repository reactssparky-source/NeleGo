import { tr, kn, brief } from "../i18n";
import { useEffect, useState } from "react";
import { ArrowUpRight, BedDouble, ExternalLink } from "lucide-react";
import type { MapSite } from "../data/mapSites";
import type { NearbyItem, NearbyResult } from "./NearbySearch";
import Modal from "./Modal";

const distance = (km: number) => (km < 1 ? Math.round(km * 1000) + " m" : km.toFixed(1) + " km");

export default function MapSiteDialog({
  site,
  radius,
  onClose,
  onGuide,
  onRoute,
  onReport,
  onStays,
}: {
  site: MapSite;
  radius: number;
  onClose: () => void;
  onGuide: () => void;
  onReport: () => void;
  onRoute: (p?: NearbyItem) => void;
  onStays: (radius?: number, id?: string) => void;
}) {
  const [items, setItems] = useState<NearbyItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [lat, lng] = site.coordinates;
  // Fast, local PostGIS preview. Only the full stays search needs partner services.
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
      radiusKm: "50",
      kind: "stay",
      limit: "3",
    });
    fetch("/api/nearby?" + query, { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data: NearbyResult = await r.json();
        if (!controller.signal.aborted) setItems(data.items);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [lat, lng]);
  // Offer a wider area explicitly when fewer than three choices are available.
  const nearest = items?.at(-1)?.distanceKm ?? 0;
  const range = nearest <= radius ? radius : nearest <= 10 ? 10 : nearest <= 20 ? 20 : 50;
  const matches = items?.filter((p) => p.distanceKm <= range) || [];
  return (
    <Modal title={site.name} onClose={onClose}>
      <div className="detail-cover site-cover">
        <img src={site.guide.image} alt={site.guide.imageAlt} />
        <div>
          <span className="eyebrow">
            {tr(site.guide.district)} {tr("district")}
          </span>
          <h2>{tr(site.name)}</h2>
        </div>
      </div>
      <div className="site-body">
        <p>{kn ? brief(site.guide) : site.story}</p>
        <h3>{tr("On your visit")}</h3>
        <p>{kn ? tr(site.guide.season) + " · " + tr(site.guide.duration) : site.detail}</p>
        <div className="place-tools">
          <button className="conserve-link" onClick={() => onRoute()}>
            {" "}
            {tr("Route from here →")}{" "}
          </button>
          <button className="conserve-link" onClick={onReport}>
            {" "}
            {tr("Report a concern ↗")}{" "}
          </button>
        </div>
        <section
          className="site-lodging"
          aria-label={tr("Nearest mapped stays")}
          aria-live="polite"
        >
          <h3>{tr("Closest stays")}</h3>
          {failed ? (
            <p>{tr("Preview unavailable. Try the full stay search below.")}</p>
          ) : !items ? (
            <p>{tr("Looking nearby…")}</p>
          ) : !matches.length ? (
            <p>
              {tr("No stays in our local directory within 50 km. Check the booking sites below.")}
            </p>
          ) : (
            <>
              {range > radius && (
                <p>
                  {" "}
                  {tr("Fewer than three choices within")} {radius} {tr("km. Showing options up to")}{" "}
                  {range} {tr("km away.")}{" "}
                </p>
              )}
              {matches.map((p) => (
                <div className="preview-stay" key={p.id}>
                  <button className="site-stay" onClick={() => onStays(range, p.id)}>
                    <span>{p.name}</span>
                    <span>{distance(p.distanceKm)}</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </button>
                  <button
                    className="preview-route"
                    aria-label={"Directions to " + p.name}
                    onClick={() => onRoute(p)}
                  >
                    {" "}
                    {tr("Route")}{" "}
                  </button>
                </div>
              ))}
              <small>
                {" "}
                {tr("Straight-line distance · Check the route before travelling.")}{" "}
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                  © OpenStreetMap contributors
                </a>
              </small>
            </>
          )}
        </section>
        <div className="site-actions">
          <button className="site-guide" onClick={onGuide}>
            {" "}
            {tr("Full guide")}{" "}
          </button>
          <a
            href={site.source}
            target="_blank"
            rel="noreferrer"
            aria-label={tr("Visitor information (opens in a new tab)")}
          >
            {" "}
            {tr("Source")} <ExternalLink size={15} />
          </a>
          <button className="button dark" onClick={() => onStays(range)}>
            <BedDouble size={16} />{" "}
            {range > radius ? "Search within " + range + " km" : tr("Nearby stays")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
