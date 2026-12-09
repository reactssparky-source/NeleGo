import { tr } from "../i18n";
/** The journey dialog; state and actions are supplied by useNeleGo. */
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowRight, Bookmark, Compass, LoaderCircle, Download, Trash2 } from "lucide-react";
import AccountPanel from "../components/AccountPanel";
import EditorDesk from "../components/EditorDesk";
import Modal from "../components/Modal";

export default function JourneyDialog({ model }: { model: AppModel }) {
  const {
    all,
    saved,
    saveBusy,
    savedError,
    savedLoading,
    modal,
    setModal,
    loadSaved,
    openDestination,
    toggleSave,
    exportJourney,
  } = model;
  return (
    <>
      {modal === "saved" && (
        <Modal title={tr("My Karnataka journey")} onClose={() => setModal(null)}>
          <div className="simple-modal saved-modal">
            <span className="eyebrow">
              <Bookmark size={14} /> {tr("GOOD PLACES, KEPT CLOSE")}{" "}
            </span>
            <h2>
              {" "}
              {tr("My")} <em>{tr("journey.")}</em>
            </h2>
            <p>{tr("A little collection of places you’d love to find yourself.")}</p>
            <AccountPanel places={all} onChange={loadSaved} />
            <EditorDesk model={model} />
            {savedLoading ? (
              <p className="loading-copy">
                <LoaderCircle className="spin" size={18} /> {tr("Finding your saved places…")}{" "}
              </p>
            ) : savedError ? (
              <div className="error-message">
                <p>{savedError}</p>
                <button onClick={loadSaved}>{tr("Try again")}</button>
              </div>
            ) : saved.length === 0 ? (
              <div className="empty-saved">
                <Compass size={40} />
                <h3>{tr("Every journey starts somewhere.")}</h3>
                <p>{tr("Tap the bookmark on any destination to keep it here.")}</p>
                <button
                  className="button dark"
                  onClick={() => {
                    setModal(null);
                    document.getElementById("explore")?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  {" "}
                  {tr("Find your first place")} <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              <>
                <div className="saved-list">
                  {all
                    .filter((d) => saved.includes(d.id))
                    .map((d) => (
                      <div key={d.id}>
                        <button className="saved-place-link" onClick={() => openDestination(d.id)}>
                          <img src={d.image} alt="" />
                          <span>
                            <strong>{tr(d.name)}</strong>
                            <small>
                              {tr(d.district)} · {tr(d.duration)}
                            </small>
                          </span>
                        </button>
                        <button
                          className="icon-button"
                          aria-label={`Remove ${tr(d.name)} from saved places`}
                          disabled={savedLoading || saveBusy.includes(d.id)}
                          onClick={() => toggleSave(d.id)}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    ))}
                </div>
                <button className="button dark full-width" onClick={exportJourney}>
                  <Download size={16} /> {tr("Take my travel notes along")}{" "}
                </button>
                <p className="small-note">
                  {" "}
                  {tr("A collection of saved places, ready for you to plan in your own time.")}{" "}
                </p>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
