/** The observation dialog; state and actions are supplied by useNeleGo. */
import type { AppModel } from "../hooks/useNeleGo";
import { ArrowRight, ArrowUpRight, Leaf, Check, LoaderCircle } from "lucide-react";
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
        <Modal title="Share a heritage observation" onClose={() => setModal(null)}>
          <div className="simple-modal">
            <span className="eyebrow">
              <Leaf size={14} /> LITTLE NOTES. BETTER CARE.
            </span>
            {receipt ? (
              <div className="receipt">
                <span className="receipt-check">
                  <Check size={27} />
                </span>
                <h2>
                  Thank you
                  <br />
                  for <em>looking closer.</em>
                </h2>
                <p>
                  NeleGo received your report. Open My reports in the conservation section to track
                  updates.
                </p>
                <span className="receipt-id">Reference {receipt.slice(0, 8).toUpperCase()}</span>
                <p className="small-note">
                  Reports stay in NeleGo. For urgent damage, contact the site caretaker directly.
                </p>
                <button className="button dark" onClick={() => setModal(null)}>
                  Back to the journey <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              <>
                <h2>
                  Care starts
                  <br />
                  with <em>noticing.</em>
                </h2>
                <p>
                  Describe what you saw. Leave out names and personal details. Share stories only
                  with the storyteller’s permission.
                </p>
                {model.tradition && (
                  <p>
                    <strong>{model.tradition}</strong> · Share only material you have permission to
                    document. Change the suggested site if needed.
                  </p>
                )}
                <form className="observation-form" onSubmit={submitObservation}>
                  <label>
                    {model.tradition ? "Choose a site connected to this memory" : "Which place?"}
                    <select name="destinationId" defaultValue={destination.id} required>
                      {all.map((d) => (
                        <option value={d.id} key={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    What did you notice?
                    <select
                      name="kind"
                      required
                      defaultValue={model.tradition ? "Living heritage or oral tradition" : ""}
                    >
                      <option value="" disabled>
                        Choose a topic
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
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Visit date (optional)
                    <input
                      name="observedOn"
                      type="date"
                      min="1900-01-01"
                      max={new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)}
                    />
                  </label>
                  <label>
                    Where at the site? (optional)
                    <input
                      name="location"
                      maxLength={180}
                      placeholder="For example, beside the east entrance"
                    />
                  </label>
                  <label>
                    Your observation
                    <textarea
                      name="message"
                      defaultValue={model.tradition ? model.tradition + " — " : ""}
                      required
                      minLength={15}
                      maxLength={1500}
                      rows={4}
                      placeholder="A little detail helps. What did you see, and where?"
                    />
                  </label>
                  <span className="small-note">
                    15–1,500 characters. NeleGo editors can review your report. It stays private and
                    is not forwarded to authorities.
                  </span>
                  {observationError && (
                    <p className="error-message" role="alert">
                      {observationError}
                    </p>
                  )}
                  <button className="button dark full-width" disabled={observationBusy}>
                    {observationBusy ? (
                      <>
                        <LoaderCircle className="spin" size={17} />
                        Saving your observation…
                      </>
                    ) : (
                      <>
                        Submit report <ArrowUpRight size={17} />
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
