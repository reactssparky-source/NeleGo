/** Hero photograph, latest tagline, search form and aligned decorative arrow. */
import WinterTouch from "../components/WinterTouch";
import type { AppModel } from "../hooks/useNeleGo";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  MapPin,
  Search,
  Leaf,
  LoaderCircle,
} from "lucide-react";

export default function HeroSection({ model }: { model: AppModel }) {
  const { query, setQuery, region, setRegion, loading, search } = model;
  return (
    <section className="hero" id="home" aria-labelledby="hero-title">
      <img
        className="hero-landscape"
        src="/images/ghats.jpg"
        alt="Green ridges of the Western Ghats in Karnataka, wrapped in drifting mist"
        fetchPriority="high"
      />
      <div className="hero-shade" />
      <WinterTouch />
      <div className="hero-content page-width">
        <div className="hero-eyebrow">
          <span /> ONE KARNATAKA. MANY WORLDS.
        </div>
        <h1 id="hero-title">
          Some places
          <br />
          stay <em>with you.</em>
        </h1>
        <p>
          Find your kind of wonder. In ancient stones,
          <br className="desktop-br" /> misty hills, and the stories in between.
        </p>
        <a className="hero-cta" href="#explore">
          Find your Karnataka <ArrowUpRight size={19} />
        </a>
      </div>
      <div className="hero-side-note">
        13.1° N &nbsp; 75.3° E <span>THE WESTERN GHATS</span>
      </div>
      <a className="hero-scroll" href="#explore" aria-label="Scroll to explore">
        <ArrowDown size={16} />
        <span>TAKE THE SLOW ROAD</span>
      </a>
      <div className="search-dock page-width">
        <form onSubmit={(e) => search(e)}>
          <label className="search-place">
            <Search size={21} />
            <span>
              <span className="field-label">WHERE DOES YOUR HEART GO?</span>
              <input
                type="search"
                placeholder="A place, a feeling, a little escape…"
                aria-label="Search a destination"
                value={query}
                maxLength={120}
                onChange={(e) => setQuery(e.target.value)}
              />
            </span>
          </label>
          <label className="region-field">
            <MapPin size={19} />
            <span>
              <span className="field-label">PICK A REGION</span>
              <select
                aria-label="Region"
                value={region}
                onChange={(e) => setRegion(e.target.value)}
              >
                <option value="all">All of Karnataka</option>
                {Array.from(new Set(model.all.map((p) => p.region)))
                  .sort()
                  .map((r) => (
                    <option key={r}>{r}</option>
                  ))}
              </select>
            </span>
          </label>
          <div className="search-action">
            <div className="hero-note">
              <span className="handwritten">A little closer to what matters.</span>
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
                  Let’s explore <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>
        </form>
        <div className="popular-searches">
          <span>A little inspiration:</span>
          {["Hampi", "Coorg", "Gokarna"].map((t) => (
            <button
              key={t}
              onClick={() => {
                setQuery(t);
                setRegion("all");
                search(undefined, "all", t, "all", "all", false);
              }}
            >
              {t}
              <ArrowUpRight size={11} />
            </button>
          ))}
          <span className="search-footnote">
            <Leaf size={12} /> Good journeys leave lighter footprints.
          </span>
        </div>
      </div>
    </section>
  );
}
