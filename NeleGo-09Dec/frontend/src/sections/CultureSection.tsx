import { tr } from "../i18n";
/** Editorial stories about culture, food and craft. */
import LivingHeritage from "../components/LivingHeritage";
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowUpRight } from "lucide-react";
import { stories } from "../data/stories";

export default function CultureSection({ model }: { model: AppModel }) {
  const { category, loading, setModal, setStory } = model;
  return (
    <section className="culture-section" id="culture">
      <div className="page-width">
        <div className="section-heading reveal">
          <div>
            <span className="eyebrow">{tr("THE HEART OF A PLACE IS ITS PEOPLE")}</span>
            <h2>
              {" "}
              {tr("Come for the view.")} <br />
              <em>{tr("Stay for the feeling.")}</em>
            </h2>
          </div>
          <p className="culture-heading-copy">
            {" "}
            {tr("A shared meal. A story on a stage.")} <br />{" "}
            {tr("Something made slowly, by hand.")} <br />{" "}
            {tr("This is the Karnataka you take home.")}{" "}
          </p>
        </div>
        <div className="stories-grid">
          {stories.map((s, i) => (
            <button
              key={s.id}
              className={`story-card story-${i} reveal`}
              onClick={() => {
                setStory(s);
                setModal("story");
              }}
            >
              <div className="story-image">
                <img
                  src={s.image}
                  alt={
                    s.id === "yakshagana"
                      ? tr("Yakshagana performer in vivid traditional costume")
                      : s.id === "food"
                        ? tr("Traditional neer dose served with accompaniments")
                        : tr("Delicate sculptural details of Karnataka’s Hoysala architecture")
                  }
                  loading="lazy"
                />
                <span>
                  <ArrowUpRight size={21} />
                </span>
              </div>
              <div className="story-copy">
                <span className="eyebrow">{tr(s.category)}</span>
                <h3>{tr(s.title)}</h3>
                <p>{tr(s.subtitle)}</p>
              </div>
            </button>
          ))}
        </div>
        <LivingHeritage model={model} />
      </div>
    </section>
  );
}
