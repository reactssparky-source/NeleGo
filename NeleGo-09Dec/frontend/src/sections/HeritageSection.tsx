import { tr } from "../i18n";
/** The living heritage story and the heritage filter shortcut. */
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowUpRight, Leaf, Landmark } from "lucide-react";

export default function HeritageSection({ model }: { model: AppModel }) {
  const { setQuery, setRegion, loading, search } = model;
  return (
    <section className="heritage-section" id="heritage">
      <div className="page-width heritage-layout">
        <div className="heritage-visual reveal">
          <img
            src="/images/hampi.jpg"
            alt={tr(
              "Hampi’s stone chariot, surrounded by the remains of Vijayanagara architecture",
            )}
            loading="lazy"
          />
          <div className="heritage-image-label">
            <Landmark size={15} />
            <span>
              {" "}
              {tr("HAMPI, VIJAYANAGARA")} <small>{tr("Stories carved in stone.")}</small>
            </span>
          </div>
          <div className="heritage-stamp">
            <Leaf size={21} />
            <span>
              {" "}
              {tr("THE PAST")} <br /> {tr("IS A PRESENT.")}{" "}
            </span>
          </div>
        </div>
        <div className="heritage-copy reveal">
          <span className="eyebrow">{tr("OLDER THAN A MEMORY. STILL ALIVE.")}</span>
          <h2>
            {" "}
            {tr("History lives")} <br />
            <em>{tr("in the details.")}</em>
          </h2>
          <p>
            {" "}
            {tr(
              "Our heritage isn’t behind glass. It lives in temple courtyards, in a sculptor’s hands, in the stories someone’s grandmother still tells.",
            )}{" "}
          </p>
          <p>{tr("Walk through it with curiosity. Leave it with care.")}</p>
          <div className="heritage-facts">
            <div>
              <span>01</span>
              <p>
                {" "}
                {tr("Know the story")}
                <small>{tr("Go beyond the photograph.")}</small>
              </p>
            </div>
            <div>
              <span>02</span>
              <p>
                {" "}
                {tr("Meet its keepers")}
                <small>{tr("Choose a local guide.")}</small>
              </p>
            </div>
            <div>
              <span>03</span>
              <p>
                {" "}
                {tr("Leave it whole")}
                <small>{tr("Let the next person feel the wonder.")}</small>
              </p>
            </div>
          </div>
          <button
            className="button dark"
            onClick={() => {
              setQuery("");
              setRegion("all");
              search(undefined, "heritage", "", "all");
            }}
          >
            {" "}
            {tr("Browse heritage sites")} <ArrowUpRight size={17} />
          </button>
          <a className="conserve-link walk-link" href="#timewalk">
            {tr("History & photos")} ↓
          </a>
          <a className="conserve-link" href="#care">
            {" "}
            {tr("Report changes at a site ↗")}{" "}
          </a>
        </div>
      </div>
    </section>
  );
}
