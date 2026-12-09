import { tr, t } from "../i18n";
/** The observation dialog; state and actions are supplied by useNeleGo. */
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowRight, ArrowUpRight, Leaf, Check, LoaderCircle } from "lucide-react";
import PhotoField from "../components/PhotoField";
import Modal from "../components/Modal";

export default function ObservationDialog({ model }: { model: AppModel }) {
  const {
    all,
    modal,
    setModal,
    destination,
    observationBusy,
    observationError,
    receipt,
    submitObservation,
  } = model;
  return (
    <>
      {modal === "observation" && (
        <Modal title={tr("Share a heritage observation")} onClose={() => setModal(null)}>
          <div className="simple-modal">
            <span className="eyebrow">
              <Leaf size={14} /> {tr("LITTLE NOTES. BETTER CARE.")}{" "}
            </span>
            {receipt ? (
              <div className="receipt">
                <span className="receipt-check">
                  <Check size={27} />
                </span>
                <h2>
                  {" "}
                  {tr("Thank you")} <br /> {tr("for")} <em>{tr("looking closer.")}</em>
                </h2>
                <p>
                  {" "}
                  {tr(
                    "NeleGo received your report. Open My reports in the conservation section to track updates.",
                  )}{" "}
                </p>
                <span className="receipt-id">
                  {tr("Reference")} {receipt.slice(0, 8).toUpperCase()}
                </span>
                <p className="small-note">
                  {" "}
                  {tr(
                    "Reports stay in NeleGo. For urgent damage, contact the site caretaker directly.",
                  )}{" "}
                </p>
                <button className="button dark" onClick={() => setModal(null)}>
                  {" "}
                  {tr("Back to the journey")} <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              <>
                <h2>
                  {" "}
                  {tr("Care starts")} <br /> {tr("with")} <em>{tr("noticing.")}</em>
                </h2>
                <p>
                  {" "}
                  {tr(
                    "Describe what you saw. Leave out names and personal details. Share stories only with the storyteller’s permission.",
                  )}{" "}
                </p>
                {model.tradition && (
                  <p>
                    <strong>{tr(model.tradition)}</strong>{" "}
                    {tr(
                      "· Share only material you have permission to document. Change the suggested site if needed.",
                    )}{" "}
                  </p>
                )}
                <p className="guest-tip">
                  {t(
                    "Want to follow up from another device? Sign in through My journey before you report. Guest access ends when your visitor cookie changes.",
                    "ಬೇರೆ ಸಾಧನದಲ್ಲೂ ವರದಿ ನೋಡಬೇಕೇ? ವರದಿ ಮಾಡುವ ಮೊದಲು ನನ್ನ ಪ್ರವಾಸ ವಿಭಾಗದಲ್ಲಿ ಲಾಗಿನ್ ಮಾಡಿ. ಅತಿಥಿ ಕುಕಿ ಬದಲಾದರೆ ಆ ವರದಿ ಮತ್ತೆ ಕಾಣುವುದಿಲ್ಲ.",
                  )}
                </p>
                <form className="observation-form" onSubmit={submitObservation}>
                  <label>
                    {model.tradition
                      ? tr("Choose a site connected to this memory")
                      : tr("Which place?")}
                    <select name="destinationId" defaultValue={destination.id} required>
                      {all.map((d) => (
                        <option value={d.id} key={d.id}>
                          {tr(d.name)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {" "}
                    {tr("What did you notice?")}{" "}
                    <select
                      name="kind"
                      required
                      defaultValue={model.tradition ? "Living heritage or oral tradition" : ""}
                    >
                      <option value="" disabled>
                        {" "}
                        {tr("Choose a topic")}{" "}
                      </option>
                      {[
                        "Structural damage or cracks",
                        "Vandalism or graffiti",
                        "Garbage accumulation",
                        "Environmental deterioration",
                        "Suspected illegal encroachment",
                        "Damage to sculptures or inscriptions",
                        "Living heritage or oral tradition",
                        "Accessibility information",
                        "A local story or correction",
                      ].map((x) => (
                        <option key={x} value={x}>
                          {tr(x)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {" "}
                    {tr("Visit date (optional)")}{" "}
                    <input
                      name="observedOn"
                      type="date"
                      min="1900-01-01"
                      max={new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)}
                    />
                  </label>
                  <label>
                    {" "}
                    {tr("Where at the site? (optional)")}{" "}
                    <input
                      name="location"
                      maxLength={180}
                      placeholder={tr("For example, beside the east entrance")}
                    />
                  </label>
                  <label>
                    {" "}
                    {tr("Your observation")}{" "}
                    <textarea
                      name="message"
                      defaultValue={model.tradition ? tr(model.tradition) + " — " : ""}
                      required
                      minLength={15}
                      maxLength={1500}
                      rows={4}
                      placeholder={tr("A little detail helps. What did you see, and where?")}
                    />
                  </label>
                  <span className="small-note">
                    {" "}
                    {tr(
                      "15–1,500 characters. NeleGo editors can review your report. It stays private and is not forwarded to authorities.",
                    )}{" "}
                  </span>
                  <PhotoField />
                  {observationError && (
                    <p className="error-message" role="alert">
                      {tr(observationError)}
                    </p>
                  )}
                  <button className="button dark full-width" disabled={observationBusy}>
                    {observationBusy ? (
                      <>
                        <LoaderCircle className="spin" size={17} />{" "}
                        {tr("Saving your observation…")}{" "}
                      </>
                    ) : (
                      <>
                        {" "}
                        {tr("Submit report")} <ArrowUpRight size={17} />
                      </>
                    )}
                  </button>
                </form>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
