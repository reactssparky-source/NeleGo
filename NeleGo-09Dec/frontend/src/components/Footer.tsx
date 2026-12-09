import { tr } from "../i18n";
/** Footer navigation, project information and source links. */
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowUpRight, Leaf } from "lucide-react";
import Brand from "../components/Brand";

export default function Footer({ model }: { model: AppModel }) {
  const { setModal, openObservation } = model;
  return (
    <footer>
      <div className="page-width footer-main">
        <div>
          <Brand light />
          <p>
            {" "}
            {tr("A little closer to the land.")} <br />
            {tr("A little closer to its stories.")}{" "}
          </p>
        </div>
        <div className="footer-links">
          <div>
            <span>{tr("TAKE A LOOK AROUND")}</span>
            <a href="#explore">{tr("Explore Karnataka")}</a>
            <a href="#map">{tr("The wandering map")}</a>
            <a href="#culture">{tr("Culture & cuisine")}</a>
          </div>
          <div>
            <span>{tr("GOOD TO KNOW")}</span>
            <button onClick={() => setModal("about")}>{tr("About NeleGo")}</button>
            <button onClick={() => setModal("privacy")}>{tr("Privacy & sources")}</button>
            <button onClick={() => openObservation()}>{tr("Share an observation")}</button>
          </div>
        </div>
        <div className="footer-signoff">
          <Leaf size={25} />
          <span>
            {" "}
            {tr("Rooted in Karnataka.")} <br /> {tr("Made for the curious.")}{" "}
          </span>
          <small>ನಮ್ಮ ನೆಲೆ. ನಮ್ಮ ಹೆಮ್ಮೆ.</small>
        </div>
      </div>
      <div className="page-width footer-bottom">
        <span>
          © {new Date().getFullYear()} {tr("NeleGo. Travel with a little more heart.")}
        </span>
        <span>{tr("An independent travel & heritage project.")}</span>
        <a href="#home">
          {" "}
          {tr("Back to the beginning")} <ArrowUpRight size={13} />
        </a>
      </div>
    </footer>
  );
}
