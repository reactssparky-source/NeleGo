import { tr } from "../i18n";
/** Hero photograph, latest tagline, search form and aligned decorative arrow. */
import { searchIndex, suggest } from "../data/suggestions";
import PlaceSearch from "../components/PlaceSearch";
import WinterTouch from "../components/WinterTouch";
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowRight, ArrowUpRight, ArrowDown, MapPin, Leaf, LoaderCircle } from "lucide-react";

export default function HeroSection({ model }: { model: AppModel }) {
  const { query, setQuery, region, setRegion, loading, search } = model;
  return (
    <section className="hero" id="home" aria-labelledby="hero-title">
      <img
        className="hero-landscape"
        src="/images/ghats.jpg"
        alt={tr("Green ridges of the Western Ghats in Karnataka, wrapped in drifting mist")}
        fetchPriority="high"
      />
      <div className="hero-shade" />
      <WinterTouch />
      <div className="hero-content page-width">
        <div className="hero-eyebrow">
          <span /> {tr("ONE KARNATAKA. MANY WORLDS.")}{" "}
        </div>
        <h1 id="hero-title">
          {" "}
          {tr("Some places")} <br /> {tr("stay")} <em>{tr("with you.")}</em>
        </h1>
        <p>
          {" "}
          {tr("Find your kind of wonder. In ancient stones,")} <br className="desktop-br" />{" "}
          {tr("misty hills, and the stories in between.")}{" "}
        </p>
        <a className="hero-cta" href="#explore">
          {" "}
          {tr("Find your Karnataka")} <ArrowUpRight size={19} />
        </a>
      </div>
      <div className="hero-side-note">
        13.1° N &nbsp; 75.3° E <span>{tr("THE WESTERN GHATS")}</span>
      </div>
      <a className="hero-scroll" href="#explore" aria-label={tr("Scroll to explore")}>
        <ArrowDown size={16} />
        <span>{tr("TAKE THE SLOW ROAD")}</span>
      </a>
      <div className="search-dock page-width">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const match = suggest(searchIndex(model.all, region), query)[0];
            if (match && (match.correction || /[\u0C80-\u0CFF]/.test(query))) {
              setQuery(tr(match.label));
              void search(undefined, "all", match.query, region, match.district, false);
            } else void search(undefined, "all", query, region, "all", false);
          }}
        >
          <PlaceSearch model={model} />
          <label className="region-field">
            <MapPin size={19} />
            <span>
              <span className="field-label">{tr("PICK A REGION")}</span>
              <select
                aria-label={tr("Region")}
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              >
                <option value="all">{tr("All of Karnataka")}</option>
                {Array.from(new Set(model.all.map((p) => p.region)))
                  .sort()
                  .map((r) => (
                    <option key={r} value={r}>
                      {tr(r)}
                    </option>
                  ))}
              </select>
            </span>
          </label>
          <div className="search-action">
            <div className="hero-note">
              <span className="handwritten">{tr("A little closer to what matters.")}</span>
              <svg viewBox="0 0 80 100" aria-hidden="true">
                <path
                  d="M3 14C48 10 70 46 70 100M60 86L70 100L78 85"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <button className="search-submit" disabled={loading}>
              {loading ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                <>
                  {" "}
                  {tr("Let’s explore")} <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>
        </form>
        <div className="popular-searches">
          <span>{tr("A little inspiration:")}</span>
          {["Hampi", "Coorg", "Gokarna"].map((t) => (
            <button
              key={t}
              onClick={() => {
                setQuery(tr(t));
                setRegion("all");
                search(undefined, "all", t, "all", "all", false);
              }}
            >
              {tr(t)}
              <ArrowUpRight size={11} />
            </button>
          ))}
          <span className="search-footnote">
            <Leaf size={12} /> {tr("Good journeys leave lighter footprints.")}{" "}
          </span>
        </div>
      </div>
    </section>
  );
}
