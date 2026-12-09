import { tr, kn, brief } from "../i18n";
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
              <span className="eyebrow">
                {tr(destination.district).toUpperCase()} {tr("· KARNATAKA")}
              </span>
              <h2>{tr(destination.name)}</h2>
              <span lang={kn ? "en" : "kn"}>{kn ? destination.name : destination.kannada}</span>
            </div>
          </div>
          <div className="detail-inner">
            <div className="detail-intro-row">
              <p>{kn ? tr(destination.categoryLabel) : destination.tagline}</p>
              <button
                className={`button ${saved.includes(destination.id) ? "saved-button" : "dark"}`}
                onClick={() => toggleSave(destination.id)}
                disabled={savedLoading || saveBusy.includes(destination.id)}
              >
                <Bookmark
                  size={15}
                  fill={saved.includes(destination.id) ? "currentColor" : "none"}
                />
                {saved.includes(destination.id) ? tr("Saved to my journey") : tr("Save this place")}
              </button>
            </div>
            <div className="detail-tabs" role="tablist" aria-label={tr("Destination information")}>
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
                  {tr(t.name)}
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
                  {kn && <p className="detail-lead">{brief(destination)}</p>}
                  {kn ? (
                    <details className="english-notes">
                      <summary>ವಿಸ್ತೃತ ಮಾಹಿತಿ ಮತ್ತು ಇತಿಹಾಸ (English)</summary>
                      <p lang="en">{destination.intro}</p>
                      <p lang="en">{destination.history}</p>
                    </details>
                  ) : (
                    <>
                      <p className="detail-lead">{destination.intro}</p>
                      <h3>{tr("A little history")}</h3>
                      <p>{destination.history}</p>
                    </>
                  )}
                  <div className="status-box">
                    <ShieldCheck size={21} />
                    <div>
                      <span className="eyebrow">{tr("HERITAGE & VISITING STATUS")}</span>
                      <h4>{tr(destination.status)}</h4>
                      <p>{tr(destination.statusNote)}</p>
                      <small>
                        {" "}
                        {tr("Guide reviewed")}{" "}
                        {new Intl.DateTimeFormat(kn ? "kn-IN" : "en-IN", {
                          dateStyle: "long",
                          timeZone: "UTC",
                        }).format(new Date(destination.reviewedAt))}{" "}
                        {tr("· Access is not monitored live.")}{" "}
                      </small>
                    </div>
                  </div>
                </>
              )}
              {tab === "nearby" && (
                <>
                  <h3>{tr("Let one place lead to another.")}</h3>
                  <p>
                    {" "}
                    {tr(
                      "These nearby stops make a thoughtful addition to your visit. Map links show their location; travel times depend on your route.",
                    )}{" "}
                  </p>
                  <div className="nearby-list">
                    {destination.nearby.map((p, i) => (
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${p.coordinates[0]}&mlon=${p.coordinates[1]}#map=14/${p.coordinates[0]}/${p.coordinates[1]}`}
                        target="_blank"
                        rel="noreferrer"
                        key={tr(p.name)}
                      >
                        <span>0{i + 1}</span>
                        <div>
                          <h4>{tr(p.name)}</h4>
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
                    {" "}
                    {tr("Find it on our map")} <MapPin size={16} />
                  </button>
                </>
              )}
              {tab === "culture" && (
                <>
                  <span className="eyebrow">{tr("LIVING CULTURE")}</span>
                  <h3>{destination.culture.title}</h3>
                  <p>{destination.culture.text}</p>
                  <h3 className="food-title">
                    <Utensils size={19} /> {tr("A few things worth tasting")}{" "}
                  </h3>
                  <div className="food-list">
                    {destination.food.map((f, i) => (
                      <div key={tr(f.name)}>
                        <span>0{i + 1}</span>
                        <section>
                          <h4>{tr(f.name)}</h4>
                          <p>{f.description}</p>
                        </section>
                      </div>
                    ))}
                  </div>
                  <small className="muted">
                    {" "}
                    {tr(
                      "Recipes and ingredients vary by kitchen. Ask your host about allergies and dietary needs.",
                    )}{" "}
                  </small>
                </>
              )}
              {tab === "visit" && (
                <>
                  <div className="visit-facts">
                    <div>
                      <CalendarDays size={22} />
                      <small>{tr("A GOOD SEASON")}</small>
                      <h4>{tr(destination.season)}</h4>
                    </div>
                    <div>
                      <Clock size={22} />
                      <small>{tr("MAKE SOME TIME")}</small>
                      <h4>{tr(destination.duration)}</h4>
                    </div>
                  </div>
                  <h3>{tr("One small travel note")}</h3>
                  <p>{tr(destination.tip)}</p>
                  <h3 className="food-title">
                    <Accessibility size={20} /> {tr("Access & getting around")}{" "}
                  </h3>
                  <p>{tr(destination.access)}</p>
                  <div className="care-tip">
                    <Leaf size={21} />
                    <p>{tr(destination.care)}</p>
                  </div>
                  <a
                    className="button dark"
                    href={destination.source}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {" "}
                    {tr("Check official visitor information")} <ExternalLink size={15} />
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
                {" "}
                {tr("Nearby stays →")}{" "}
              </button>
              <button
                className="conserve-link"
                onClick={() => {
                  setModal(null);
                  setSelected(destination);
                  requestAnimationFrame(() =>
                    window.dispatchEvent(
                      new CustomEvent("nelego-plan-road", { detail: destination }),
                    ),
                  );
                }}
              >
                {" "}
                {tr("Plan a route →")}{" "}
              </button>
            </div>
            <div className="detail-sources">
              <span>{tr("GO A LITTLE DEEPER")}</span>
              <a href={destination.source} target="_blank" rel="noreferrer">
                {" "}
                {tr("Guide source")} <ExternalLink size={12} />
              </a>
              {destination.heritageSource && (
                <a href={destination.heritageSource} target="_blank" rel="noreferrer">
                  {" "}
                  {tr("UNESCO record")} <ExternalLink size={12} />
                </a>
              )}
              <button onClick={() => openObservation(destination.id)}>
                {" "}
                {tr("Report a concern or correction")}{" "}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
