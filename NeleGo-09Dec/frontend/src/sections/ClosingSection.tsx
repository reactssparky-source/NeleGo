import { tr } from "../i18n";
/** The final welcome message and exploration link. */
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowUpRight } from "lucide-react";

export default function ClosingSection({ model }: { model: AppModel }) {
  return (
    <section className="last-note page-width reveal">
      <span lang="kn">ಮತ್ತೆ ಬನ್ನಿ.</span>
      <h2>{tr("There’s always another road home.")}</h2>
      <p>{tr("Karnataka is waiting. Take your time getting here.")}</p>
      <a href="#explore">
        {" "}
        {tr("Find a place that feels like you")} <ArrowUpRight size={16} />
      </a>
    </section>
  );
}
