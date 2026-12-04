/** Responsible travel advice and the observation-form shortcut. */
import ReportLog from "../components/ReportLog";
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowUpRight, Leaf, Heart, ShieldCheck } from "lucide-react";

export default function CareSection({ model }: { model: AppModel }) {
  const { openObservation } = model;
  return (
    <section className="care-section page-width" id="care">
      <div className="care-card reveal">
        <div className="care-copy">
          <span className="eyebrow">
            <Leaf size={14} /> HERITAGE CONSERVATION
          </span>
          <h2>
            Help protect
            <br />
            <em>this place.</em>
          </h2>
          <p>
            Spotted a crack, graffiti or waste? Help document changes to a site and follow up with
            the NeleGo team.
          </p>
          <button className="button light" onClick={() => openObservation(model.selected.id)}>
            Report a concern <ArrowUpRight size={17} />
          </button>
          <ReportLog />
        </div>
        <div className="care-principles">
          <div>
            <span>
              <Leaf size={21} />
            </span>
            <section>
              <h3>Take memories. Carry back your waste.</h3>
              <p>Refill your bottle. Keep trails, beaches and courtyards clean.</p>
            </section>
          </div>
          <div>
            <span>
              <Heart size={20} />
            </span>
            <section>
              <h3>Local hands. Lasting connections.</h3>
              <p>Eat local, choose community stays and support the makers.</p>
            </section>
          </div>
          <div>
            <span>
              <ShieldCheck size={21} />
            </span>
            <section>
              <h3>Old stones deserve gentle footsteps.</h3>
              <p>Respect sacred spaces. Look closely. Leave every carving untouched.</p>
            </section>
          </div>
        </div>
        <div className="care-contour" aria-hidden="true" />
      </div>
    </section>
  );
}
