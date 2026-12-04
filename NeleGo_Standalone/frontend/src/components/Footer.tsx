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
            A little closer to the land.
            <br />A little closer to its stories.
          </p>
        </div>
        <div className="footer-links">
          <div>
            <span>TAKE A LOOK AROUND</span>
            <a href="#explore">Explore Karnataka</a>
            <a href="#map">The wandering map</a>
            <a href="#culture">Culture & cuisine</a>
          </div>
          <div>
            <span>GOOD TO KNOW</span>
            <button onClick={() => setModal("about")}>About NeleGo</button>
            <button onClick={() => setModal("privacy")}>Privacy & sources</button>
            <button onClick={() => openObservation()}>Share an observation</button>
          </div>
        </div>
        <div className="footer-signoff">
          <Leaf size={25} />
          <span>
            Rooted in Karnataka.
            <br />
            Made for the curious.
          </span>
          <small>ನಮ್ಮ ನೆಲೆ. ನಮ್ಮ ಹೆಮ್ಮೆ.</small>
        </div>
      </div>
      <div className="page-width footer-bottom">
        <span>© {new Date().getFullYear()} NeleGo. Travel with a little more heart.</span>
        <span>An independent travel & heritage project.</span>
        <a href="#home">
          Back to the beginning <ArrowUpRight size={13} />
        </a>
      </div>
    </footer>
  );
}
