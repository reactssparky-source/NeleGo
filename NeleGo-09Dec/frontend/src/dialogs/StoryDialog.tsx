import { tr } from "../i18n";
/** The story dialog; state and actions are supplied by useNeleGo. */
import type { AppModel } from "../hooks/useNeleGo";
import { Leaf, ExternalLink } from "lucide-react";
import Modal from "../components/Modal";

export default function StoryDialog({ model }: { model: AppModel }) {
  const { category, modal, setModal, story } = model;
  return (
    <>
      {modal === "story" && (
        <Modal title={story.title} onClose={() => setModal(null)}>
          <img className="story-modal-image" src={story.image} alt="" />
          <div className="simple-modal">
            <span className="eyebrow">{tr(story.category)}</span>
            <h2 className="story-modal-title">{tr(story.title)}</h2>
            <p>{tr(story.text)}</p>
            <div className="care-tip">
              <Leaf size={21} />
              <p>{tr(story.tip)}</p>
            </div>
            <a className="text-button" href={story.source} target="_blank" rel="noreferrer">
              {tr("Check official visitor information")} <ExternalLink size={14} />
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}
