import { tr, kn, brief } from "../i18n";
/** Destination filters, result cards, bookmarks and empty states. */
import type { AppModel } from "../hooks/useNeleGo";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  Bookmark,
  MapPin,
  Compass,
  Clock,
  X,
  LoaderCircle,
} from "lucide-react";
import DistrictFilters from "../components/DistrictFilters";
import CategoryIcon from "../components/CategoryIcon";
import { categories } from "../data/categories";

export default function ExploreSection({ model }: { model: AppModel }) {
  const {
    all,
    places,
    query,
    setQuery,
    region,
    setRegion,
    category,
    expanded,
    setExpanded,
    loading,
    searchError,
    saved,
    saveBusy,
    savedLoading,
    search,
    openDestination,
    toggleSave,
    shown,
  } = model;
  return (
    <section className="explore-section page-width" id="explore">
      <div className="section-heading reveal">
        <div>
          <span className="eyebrow">
            <span className="mini-line" /> {tr("A PLACE FOR EVERY PART OF YOU")}{" "}
          </span>
          <h2>
            {" "}
            {tr("Where will your")} <br /> {tr("curiosity")} <em>{tr("take you?")}</em>
          </h2>
        </div>
        <div className="heading-aside">
          <p>
            {" "}
            {tr("Some days call for a mountain.")} <br /> {tr("Others, a story older than time.")}{" "}
            <br /> {tr("There’s a Karnataka for all of them.")}{" "}
          </p>
          <a href="#map">
            {" "}
            {tr("Wander on the map")} <ArrowUpRight size={15} />
          </a>
        </div>
      </div>
      <DistrictFilters model={model} />
      <div className="filter-row">
        <div className="category-filters" aria-label={tr("Filter destinations")}>
          {categories.map((c) => (
            <button
              className={category === c.id ? "active" : ""}
              aria-pressed={category === c.id}
              key={c.id}
              onClick={() => search(undefined, c.id)}
            >
              <CategoryIcon category={c.id} />
              {tr(c.label)}
            </button>
          ))}
        </div>
        <span className="result-count" aria-live="polite">
          {loading
            ? tr("Finding your places…")
            : kn
              ? places.length + " ತಾಣಗಳು"
              : `${places.length} places, endless possibilities`}
        </span>
      </div>
      {searchError && (
        <p className="error-message" role="alert">
          {searchError}
          <button onClick={() => search()}>{tr("Try again")}</button>
        </p>
      )}
      {places.length === 0 && !loading ? (
        <div className="empty-results">
          <Compass size={34} />
          <h3>{tr("Let’s take a different road.")}</h3>
          <p>{tr("No places match that search yet. Try a destination, district or “coffee”.")}</p>
          <button
            className="button primary"
            onClick={() => {
              setQuery("");
              setRegion("all");
              search(undefined, "all", "", "all", "all", false);
            }}
          >
            {" "}
            {tr("Explore all Karnataka")} <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <div className={`destination-grid ${loading ? "is-loading" : ""}`} aria-busy={loading}>
          {shown.map((d, i) => (
            <article
              className="destination-card reveal"
              key={d.id}
              style={{ transitionDelay: `${(i % 4) * 60}ms` }}
            >
              <div className="card-image-wrap">
                <button
                  className="card-image-button"
                  onClick={() => openDestination(d.id)}
                  aria-label={`${tr("Explore")} ${tr(d.name)}`}
                >
                  <img src={d.image} alt={d.imageAlt} loading="lazy" />
                </button>
                <span className="card-category">
                  <CategoryIcon category={d.category} size={12} />
                  {tr(d.categoryLabel)}
                </span>
                <button
                  className={`bookmark-button ${saved.includes(d.id) ? "is-saved" : ""}`}
                  aria-label={`${saved.includes(d.id) ? tr("Unsave") : tr("Save")} ${d.name}`}
                  aria-pressed={saved.includes(d.id)}
                  onClick={() => toggleSave(d.id)}
                  disabled={savedLoading || saveBusy.includes(d.id)}
                >
                  {saveBusy.includes(d.id) ? (
                    <LoaderCircle size={16} className="spin" />
                  ) : (
                    <Bookmark size={16} fill={saved.includes(d.id) ? "currentColor" : "none"} />
                  )}
                </button>
                <div className="card-image-bottom">
                  <span lang={kn ? "en" : "kn"}>{kn ? d.name : d.kannada}</span>
                  <span className="card-number">
                    {String(all.findIndex((p) => p.id === d.id) + 1).padStart(2, "0")}
                  </span>
                </div>
              </div>
              <div className="card-copy">
                <div className="card-location">
                  <MapPin size={11} />
                  {tr(d.district).toUpperCase()}
                </div>
                <button className="card-title" onClick={() => openDestination(d.id)}>
                  <h3>{tr(d.name)}</h3>
                  <ArrowUpRight size={21} />
                </button>
                <p>{brief(d)}</p>
                <div className="card-footer">
                  <Clock size={12} />
                  {tr(d.duration)}
                  <span />
                  <span>{tr(d.season)}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {!expanded && (
        <div className="explore-more">
          <button className="text-button" onClick={() => setExpanded(true)}>
            {" "}
            {tr("There’s more to discover")} <ArrowDown size={16} />
          </button>
          <span>
            {all.length} {tr("places across Karnataka.")}
          </span>
        </div>
      )}
      {expanded &&
        (query ||
          category !== "all" ||
          region !== "all" ||
          model.district !== "all" ||
          model.popular) && (
          <div className="explore-more">
            <button
              className="text-button"
              onClick={() => {
                setQuery("");
                setRegion("all");
                search(undefined, "all", "", "all", "all", false);
              }}
            >
              {" "}
              {tr("Clear filters & see all places")} <X size={14} />
            </button>
          </div>
        )}
    </section>
  );
}
