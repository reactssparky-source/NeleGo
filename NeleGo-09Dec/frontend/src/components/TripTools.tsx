import { tr } from "../i18n";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { NotebookPen } from "lucide-react";
import type { Destination } from "../types/destination";
type Trip = {
  mode: string;
  notice?: string;
  base: { name: string };
  schedule: {
    day: number;
    stops: { id: string | null; name: string; source: string }[];
    note: string;
    budgetTargetINR: number | null;
  }[];
  pricingNote: string;
};
export default function TripTools({
  places,
  selected,
  onOpen,
}: {
  places: Destination[];
  selected: Destination;
  onOpen: (id: string) => void;
}) {
  const [groqAvailable, setGroqAvailable] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/chat", { signal: c.signal })
      .then((r) => r.json())
      .then((d) => {
        if (!c.signal.aborted) setGroqAvailable(d.groq === true);
      })
      .catch(() => {});
    return () => c.abort();
  }, []);
  const [plan, setPlan] = useState<Trip | null>(null),
    [tripError, setTripError] = useState(""),
    [planning, setPlanning] = useState(false);
  const planRequest = useRef<AbortController | null>(null);
  useEffect(() => {
    setPlan(null);
    setTripError("");
    planRequest.current?.abort();
    setPlanning(false);
  }, [selected.id]);
  useEffect(
    () => () => {
      planRequest.current?.abort();
    },
    [],
  );
  useEffect(() => {
    const reset = () => {
      planRequest.current?.abort();
      setPlanning(false);
      setPlan(null);
      setTripError("");
    };
    window.addEventListener("nelego-account-changed", reset);
    return () => window.removeEventListener("nelego-account-changed", reset);
  }, []);
  async function itinerary(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    planRequest.current?.abort();
    const c = new AbortController();
    planRequest.current = c;
    setPlanning(true);
    setTripError("");
    setPlan(null);
    try {
      const r = await fetch("/api/itineraries", {
        method: "POST",
        signal: c.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationId: selected.id,
          days: Number(data.get("days")),
          pace: data.get("pace"),
          useAI: data.get("ai") === "on",
          preferences: data.get("preferences") || "",
          partySize: Number(data.get("group")),
          budgetINR: data.get("budget") ? Number(data.get("budget")) : null,
          interests: data.get("interest") ? [data.get("interest")] : [],
        }),
      });
      const p = await r.json();
      if (!r.ok) throw Error(p.error || "Couldn’t make a plan.");
      if (!c.signal.aborted) setPlan(p);
    } catch (e) {
      if (!c.signal.aborted) setTripError((e as Error).message);
    } finally {
      if (!c.signal.aborted) setPlanning(false);
    }
  }
  return (
    <div className="trip-tools">
      <details>
        <summary>
          <NotebookPen size={20} /> {tr("Plan a trip from")} {selected.name}
        </summary>
        <form className="tour-fields" onSubmit={itinerary}>
          <label>
            {" "}
            {tr("Days")}{" "}
            <input name="days" type="number" min={1} max={14} required defaultValue={2} />
          </label>
          <label>
            {" "}
            {tr("Travellers")}{" "}
            <input name="group" type="number" min={1} max={12} required defaultValue={1} />
          </label>
          <label>
            {" "}
            {tr("Total budget (₹, optional)")}{" "}
            <input
              name="budget"
              type="number"
              min={1}
              max={10000000}
              placeholder={tr("e.g. 8000")}
            />
          </label>
          <label>
            {" "}
            {tr("Interest")}{" "}
            <select name="interest">
              <option value="">{tr("A little of everything")}</option>
              {Array.from(new Set(places.flatMap((p) => p.types || [])))
                .sort()
                .map((t) => (
                  <option value={t} key={t}>
                    {t.replaceAll("-", " ")}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {" "}
            {tr("Pace")}{" "}
            <select name="pace">
              <option value="standard">{tr("Up to two stops a day")}</option>
              <option value="slow">{tr("One stop a day")}</option>
            </select>
          </label>
          {groqAvailable && (
            <>
              <label>
                {" "}
                {tr("Trip preferences for Groq")}{" "}
                <input
                  name="preferences"
                  maxLength={600}
                  placeholder={tr("e.g. architecture and quiet mornings")}
                />
              </label>
              <label className="inline-check">
                <input type="checkbox" name="ai" /> {tr("Use Groq to arrange my stops")}{" "}
              </label>
            </>
          )}
          <button className="button dark" disabled={planning}>
            {planning ? tr("Planning…") : tr("Build itinerary")}
          </button>
        </form>
        <div aria-live="polite">
          {tripError && <p>{tripError}</p>}
          {plan && (
            <div className="trip-result">
              <h4>
                {tr("Based in")} {plan.base.name}
              </h4>
              <p>
                {plan.notice ||
                  (plan.mode === "groq"
                    ? tr("Stops arranged by Groq using the district guide.")
                    : tr("Stops arranged using the district guide."))}
              </p>
              <ol>
                {plan.schedule.map((d) => (
                  <li key={d.day}>
                    <strong>
                      {tr("Day")} {d.day}
                    </strong>
                    {d.stops.length ? (
                      <div>
                        {d.stops.map((s) =>
                          s.id ? (
                            <button key={s.name} onClick={() => onOpen(s.id!)}>
                              {s.name}
                            </button>
                          ) : (
                            <a key={s.name} href={s.source} target="_blank" rel="noreferrer">
                              {s.name}
                            </a>
                          ),
                        )}
                      </div>
                    ) : (
                      <p>{d.note}</p>
                    )}
                    {d.budgetTargetINR !== null && (
                      <small>
                        {tr("Budget target ₹")}
                        {d.budgetTargetINR.toLocaleString("en-IN")}
                      </small>
                    )}
                  </li>
                ))}
              </ol>
              {plan.schedule[0].budgetTargetINR !== null && <p>{plan.pricingNote}</p>}
            </div>
          )}
        </div>
      </details>
    </div>
  );
}
