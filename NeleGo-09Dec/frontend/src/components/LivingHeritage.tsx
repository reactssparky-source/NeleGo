import { tr } from "../i18n";
import { useState, useEffect } from "react";
import { BookOpen, ExternalLink } from "lucide-react";
import type { AppModel } from "../hooks/useNeleGo";
type Entry = {
  id: string;
  category: string;
  title: string;
  region: string;
  guideId: string;
  story: string;
  care: string;
  source: string;
};
export default function LivingHeritage({ model }: { model: AppModel }) {
  const [entries, setEntries] = useState<Entry[]>([]),
    [active, setActive] = useState("All"),
    [error, setError] = useState(false),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setError(false);
    fetch("/api/heritage", { signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (!c.signal.aborted) setEntries(d.entries);
      })
      .catch(() => {
        if (!c.signal.aborted) setError(true);
      });
    return () => c.abort();
  }, [attempt]);
  const visible = entries.filter((e) => active === "All" || e.category === active);
  return (
    <section id="living-heritage" className="living-library" aria-labelledby="archive-title">
      <div>
        <span className="eyebrow">{tr("CULTURAL HERITAGE")}</span>
        <h3 id="archive-title">{tr("What we pass on")}</h3>
        <p>
          {tr("Explore the words, skills and rituals that people keep alive across Karnataka.")}
        </p>
      </div>
      {error ? (
        <button onClick={() => setAttempt((x) => x + 1)}>{tr("Reload cultural records")}</button>
      ) : !entries.length ? (
        <p role="status">{tr("Loading the collection…")}</p>
      ) : (
        <>
          <div className="culture-filters" aria-label={tr("Filter cultural heritage")}>
            {["All", ...new Set(entries.map((e) => e.category))].map((t) => (
              <button key={t} aria-pressed={active === t} onClick={() => setActive(t)}>
                {tr(t)}
              </button>
            ))}
          </div>
          <div className="culture-entries" key={active}>
            {visible.map((e, i) => (
              <details key={e.id} name="living-records" open={i === 0}>
                <summary>
                  <span>{tr(e.category)}</span>
                  <strong>{tr(e.title)}</strong>
                  <small>{tr(e.region)}</small>
                </summary>
                <div className="culture-essay">
                  <p>{tr(e.story)}</p>
                  <p>
                    <strong>{tr("Help preserve it.")} </strong>
                    {tr(e.care)}
                  </p>
                  <div>
                    <a href={e.source} target="_blank" rel="noreferrer">
                      {" "}
                      {tr("Read the source")} <ExternalLink size={14} />
                    </a>
                    {model.all.some((g) => g.id === e.guideId) && (
                      <button onClick={() => model.openDestination(e.guideId)}>
                        <BookOpen size={15} /> {tr("Explore a regional stop")}{" "}
                      </button>
                    )}
                    <button onClick={() => model.openObservation(e.guideId, e.title)}>
                      {" "}
                      {tr("Contribute a memory ↗")}{" "}
                    </button>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
