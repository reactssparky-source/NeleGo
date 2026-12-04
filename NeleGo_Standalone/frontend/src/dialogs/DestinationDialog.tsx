/** The destination dialog; state and actions are supplied by useNeleGo. */
import type { AppModel } from "../hooks/useNeleGo";
import {
  ArrowUpRight,
  Bookmark,
  MapPin,
  Leaf,
  Clock,
  ExternalLink,
  Accessibility,
  Utensils,
  CalendarDays,
  ShieldCheck,
} from "lucide-react";
import Modal from "../components/Modal";

export default function DestinationDialog({ model }: { model: AppModel }) {
  const {
    saved,
    saveBusy,
    savedLoading,
    modal,
    setModal,
    destination,
    tab,
    setTab,
    setSelected,
    toggleSave,
    openObservation,
  } = model;
  return (
    <>
      {modal === "destination" && (
        <Modal title={`${destination.name} travel guide`} wide onClose={() => setModal(null)}>
          <div className="detail-cover">
            <img src={destination.image} alt={destination.imageAlt} />
            <div>
              <span className="eyebrow">{destination.district.toUpperCase()} · KARNATAKA</span>
              <h2>{destination.name}</h2>
              <span lang="kn">{destination.kannada}</span>
            </div>
          </div>
          <div className="detail-inner">
            <div className="detail-intro-row">
              <p>{destination.tagline}</p>
              <button
                className={`button ${saved.includes(destination.id) ? "saved-button" : "dark"}`}
                onClick={() => toggleSave(destination.id)}
                disabled={savedLoading || saveBusy.includes(destination.id)}
              >
                <Bookmark
                  size={15}
                  fill={saved.includes(destination.id) ? "currentColor" : "none"}
                />
                {saved.includes(destination.id) ? "Saved to my journey" : "Save this place"}
              </button>
            </div>
            <div className="detail-tabs" role="tablist" aria-label="Destination information">
              {[
                { id: "overview", name: "The story" },
                { id: "nearby", name: "Nearby places" },
                { id: "culture", name: "Culture & food" },
                { id: "visit", name: "Plan your visit" },
              ].map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-controls={`panel-${t.id}`}
                  aria-selected={tab === t.id}
                  tabIndex={tab === t.id ? 0 : -1}
                  onKeyDown={(e) => {
                    const ts = ["overview", "nearby", "culture", "visit"];
                    let next = ts.indexOf(tab);
                    if (e.key === "ArrowRight") next = (next + 1) % 4;
                    else if (e.key === "ArrowLeft") next = (next + 3) % 4;
                    else if (e.key === "Home") next = 0;
                    else if (e.key === "End") next = 3;
                    else return;
                    e.preventDefault();
                    setTab(ts[next]);
                    document.getElementById(`tab-${ts[next]}`)?.focus();
                  }}
                  onClick={() => setTab(t.id)}
                >
                  {t.name}
                </button>
              ))}
            </div>
            <div
              className="detail-tab-content"
              role="tabpanel"
              id={`panel-${tab}`}
              aria-labelledby={`tab-${tab}`}
              tabIndex={0}
            >
              {tab === "overview" && (
                <>
                  <p className="detail-lead">{destination.intro}</p>
                  <h3>A little history</h3>
                  <p>{destination.history}</p>
                  <div className="status-box">
                    <ShieldCheck size={21} />
                    <div>
                      <span className="eyebrow">HERITAGE & VISITING STATUS</span>
                      <h4>{destination.status}</h4>
                      <p>{destination.statusNote}</p>
                      <small>
                        Guide reviewed{" "}
                        {new Intl.DateTimeFormat("en-IN", {
                          dateStyle: "long",
                          timeZone: "UTC",
                        }).format(new Date(destination.reviewedAt))}{" "}
                        · Access is not monitored live.
                      </small>
                    </div>
                  </div>
                </>
              )}
              {tab === "nearby" && (
                <>
                  <h3>Let one place lead to another.</h3>
                  <p>
                    These nearby stops make a thoughtful addition to your visit. Map links show
                    their location; travel times depend on your route.
                  </p>
                  <div className="nearby-list">
                    {destination.nearby.map((p, i) => (
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${p.coordinates[0]}&mlon=${p.coordinates[1]}#map=14/${p.coordinates[0]}/${p.coordinates[1]}`}
                        target="_blank"
                        rel="noreferrer"
                        key={p.name}
                      >
                        <span>0{i + 1}</span>
                        <div>
                          <h4>{p.name}</h4>
                          <p>{p.note}</p>
                        </div>
                        <ArrowUpRight size={18} />
                      </a>
                    ))}
                  </div>
                  <button
                    className="button dark"
                    onClick={() => {
                      setSelected(destination);
                      setModal(null);
                      document.getElementById("map")?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    Find it on our map <MapPin size={16} />
                  </button>
                </>
              )}
              {tab === "culture" && (
                <>
                  <span className="eyebrow">LIVING CULTURE</span>
                  <h3>{destination.culture.title}</h3>
                  <p>{destination.culture.text}</p>
                  <h3 className="food-title">
                    <Utensils size={19} /> A few things worth tasting
                  </h3>
                  <div className="food-list">
                    {destination.food.map((f, i) => (
                      <div key={f.name}>
                        <span>0{i + 1}</span>
                        <section>
                          <h4>{f.name}</h4>
                          <p>{f.description}</p>
                        </section>
                      </div>
                    ))}
                  </div>
                  <small className="muted">
                    Recipes and ingredients vary by kitchen. Ask your host about allergies and
                    dietary needs.
                  </small>
                </>
              )}
              {tab === "visit" && (
                <>
                  <div className="visit-facts">
                    <div>
                      <CalendarDays size={22} />
                      <small>A GOOD SEASON</small>
                      <h4>{destination.season}</h4>
                    </div>
                    <div>
                      <Clock size={22} />
                      <small>MAKE SOME TIME</small>
                      <h4>{destination.duration}</h4>
                    </div>
                  </div>
                  <h3>One small travel note</h3>
                  <p>{destination.tip}</p>
                  <h3 className="food-title">
                    <Accessibility size={20} /> Access & getting around
                  </h3>
                  <p>{destination.access}</p>
                  <div className="care-tip">
                    <Leaf size={21} />
                    <p>{destination.care}</p>
                  </div>
                  <a
                    className="button dark"
                    href={destination.source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Check official visitor information <ExternalLink size={15} />
                  </a>
                </>
              )}
            </div>
            <div className="place-tools guide-travel">
              <button
                className="conserve-link"
                onClick={() => {
                  setModal(null);
                  model.showChatStays(destination.id);
                }}
              >
                Nearby stays →
              </button>
              <button
                className="conserve-link"
                onClick={() => {
                  setModal(null);
                  setSelected(destination);
                  requestAnimationFrame(() =>
                    document.getElementById("directions")?.scrollIntoView({ block: "center" }),
                  );
                }}
              >
                Plan a route →
              </button>
            </div>
            <div className="detail-sources">
              <span>GO A LITTLE DEEPER</span>
              <a href={destination.source} target="_blank" rel="noreferrer">
                Guide source <ExternalLink size={12} />
              </a>
              {destination.heritageSource && (
                <a href={destination.heritageSource} target="_blank" rel="noreferrer">
                  UNESCO record <ExternalLink size={12} />
                </a>
              )}
              <button onClick={() => openObservation(destination.id)}>
                Report a concern or correction
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
