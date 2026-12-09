import { tr } from "../i18n";
("use client");
import { useEffect, useState } from "react";
import { Coffee, Wind } from "lucide-react";

/** A Karnataka winter: mist over the hills, with a little warmth in the details. */
export default function WinterTouch() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("nelego-winter");
    } catch {
      /* Private browsing still works. */
    }
    const month = new Date().getMonth();
    setEnabled(saved === null ? month >= 10 || month <= 1 : saved === "on");
  }, []);
  useEffect(() => {
    document.documentElement.dataset.season = enabled ? "winter" : "original";
    return () => {
      delete document.documentElement.dataset.season;
    };
  }, [enabled]);
  function toggle() {
    const next = !enabled;
    setEnabled(next);
    try {
      localStorage.setItem("nelego-winter", next ? "on" : "off");
    } catch {
      /* Optional preference. */
    }
  }
  return (
    <div className="winter-touch">
      <div className="winter-caption">
        <Coffee size={17} strokeWidth={1.5} />
        <span>
          {enabled ? tr("Misty mornings. Warm coffee.") : tr("A slower season in Karnataka.")}
          <small>{tr("NOVEMBER — FEBRUARY")}</small>
        </span>
      </div>
      <button
        type="button"
        onClick={toggle}
        className="winter-switch"
        aria-pressed={enabled}
        aria-label={`Winter atmosphere ${enabled ? "on" : "off"}. Toggle winter atmosphere.`}
        title={tr("A quiet seasonal look. Turn it on or off.")}
      >
        <Wind size={15} />
        <span>{tr("Winter mood")}</span>
        <i aria-hidden="true" className={enabled ? "is-on" : ""} />
      </button>
    </div>
  );
}
