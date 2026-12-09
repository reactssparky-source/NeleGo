/** Non-blocking feedback after saving places or downloading notes. */
import type { AppModel } from "../hooks/useNeleGo";
import { Check, X } from "lucide-react";

export default function Toast({ model }: { model: AppModel }) {
  const { toast, setToast } = model;
  return (
    <>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{toast}</span>
          <button aria-label="Dismiss notification" onClick={() => setToast("")}>
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}
