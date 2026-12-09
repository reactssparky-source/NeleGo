import { tr } from "../i18n";
/** The about dialog; state and actions are supplied by useNeleGo. */
import PortalIndex from "../components/PortalIndex";
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowRight } from "lucide-react";
import Modal from "../components/Modal";

export default function AboutDialog({ model }: { model: AppModel }) {
  const { modal, setModal } = model;
  return (
    <>
      {modal === "about" && (
        <Modal title={tr("About NeleGo")} onClose={() => setModal(null)}>
          <div className="simple-modal">
            <span className="eyebrow">{tr("ROOTED IN KARNATAKA")}</span>
            <h2>
              Inside <em>NeleGo</em>
            </h2>
            <p>
              NeleGo brings together Karnataka’s heritage records, local traditions and travel
              information. Its name comes from ನೆಲೆ (nele), a place to belong.
            </p>
            <PortalIndex close={() => setModal(null)} />
          </div>
        </Modal>
      )}
    </>
  );
}
