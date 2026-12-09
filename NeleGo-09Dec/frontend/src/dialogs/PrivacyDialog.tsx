import { tr } from "../i18n";
/** The privacy dialog; state and actions are supplied by useNeleGo. */
import type { AppModel } from "../hooks/useNeleGo";
import { ExternalLink } from "lucide-react";
import Modal from "../components/Modal";

export default function PrivacyDialog({ model }: { model: AppModel }) {
  const { modal, setModal } = model;
  return (
    <>
      {modal === "privacy" && (
        <Modal title={tr("Privacy and sources")} onClose={() => setModal(null)}>
          <div className="simple-modal">
            <span className="eyebrow">{tr("A LITTLE TRANSPARENCY")}</span>
            <h2>
              {" "}
              {tr("Good to")} <em>{tr("know.")}</em>
            </h2>
            <h3>{tr("Your saved places")}</h3>
            <p>
              {" "}
              {tr(
                "Saved places and observations are stored in this project’s PostgreSQL database. A random browser cookie keeps guest bookmarks together. If you create an account, we store your email, profile, password hash and saved places. A private session cookie keeps you signed in. Remove saved places any time with the bookmark button. No advertising trackers are used.",
              )}{" "}
            </p>
            <h3>{tr("Conservation reports")}</h3>
            <p>
              {" "}
              {tr(
                "Visitors can read their own submissions and follow-up notes. NeleGo editors can review the project log. Guest reports are linked to the current browser. They are not automatically sent to public authorities. Only contribute cultural material with permission. Optional photos are resized and stored privately in PostgreSQL without the original filename or embedded location metadata. Only you and NeleGo editors can view them.",
              )}{" "}
            </p>
            <h3>{tr("Your travel chat")}</h3>
            <p>
              {" "}
              {tr(
                "NeleGo AI keeps preferences, recently discussed places and your current itinerary in your journey. Guest travel memory expires after 30 days of inactivity. Use Trip memory in chat to forget the itinerary and preferences. The conversation text stays in this page. Choosing Groq or OpenAI sends your question, recent exchanges and relevant guide notes to that provider. A visitor ID and time count towards the AI usage limit.",
              )}{" "}
            </p>
            <h3>{tr("Travel information")}</h3>
            <p>
              {" "}
              {tr(
                "Destination history and heritage information draw on Karnataka Tourism, UNESCO and Government of India sources. Each guide links to its references. Each guide displays its review date. Opening hours, permits and access are not monitored live.",
              )}{" "}
            </p>
            <h3>{tr("Map & photography")}</h3>
            <p>
              {" "}
              {tr(
                "The interactive map uses Leaflet and © OpenStreetMap contributors. Map tiles and Google Fonts load from their respective providers. Photography credits and original sources are recorded in the project’s asset credits.",
              )}{" "}
            </p>
            <a className="text-button" href="/credits" target="_blank" rel="noreferrer">
              {" "}
              {tr("View photography credits")} <ExternalLink size={14} />
            </a>
            <p className="small-note">
              {" "}
              {tr(
                "NeleGo is an independent project and is not affiliated with Karnataka Tourism, ASI or UNESCO.",
              )}{" "}
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
