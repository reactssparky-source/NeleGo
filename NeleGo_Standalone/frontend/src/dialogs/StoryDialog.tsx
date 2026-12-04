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
            <span className="eyebrow">{story.category}</span>
            <h2 className="story-modal-title">{story.title}</h2>
            <p>{story.text}</p>
            <div className="care-tip">
              <Leaf size={21} />
              <p>{story.tip}</p>
            </div>
            <a className="text-button" href={story.source} target="_blank" rel="noreferrer">
              Keep exploring with Karnataka Tourism <ExternalLink size={14} />
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}
