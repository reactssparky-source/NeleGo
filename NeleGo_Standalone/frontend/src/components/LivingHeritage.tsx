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
        <span className="eyebrow">CULTURAL HERITAGE</span>
        <h3 id="archive-title">What we pass on</h3>
        <p>Explore the words, skills and rituals that people keep alive across Karnataka.</p>
      </div>
      {error ? (
        <button onClick={() => setAttempt((x) => x + 1)}>Reload cultural records</button>
      ) : !entries.length ? (
        <p role="status">Loading the collection…</p>
      ) : (
        <>
          <div className="culture-filters" aria-label="Filter cultural heritage">
            {["All", ...new Set(entries.map((e) => e.category))].map((t) => (
              <button key={t} aria-pressed={active === t} onClick={() => setActive(t)}>
                {t}
              </button>
            ))}
          </div>
          <div className="culture-entries" key={active}>
            {visible.map((e, i) => (
              <details key={e.id} name="living-records" open={i === 0}>
                <summary>
                  <span>{e.category}</span>
                  <strong>{e.title}</strong>
                  <small>{e.region}</small>
                </summary>
                <div className="culture-essay">
                  <p>{e.story}</p>
                  <p>
                    <strong>Help preserve it. </strong>
                    {e.care}
                  </p>
                  <div>
                    <a href={e.source} target="_blank" rel="noreferrer">
                      Read the source <ExternalLink size={14} />
                    </a>
                    {model.all.some((g) => g.id === e.guideId) && (
                      <button onClick={() => model.openDestination(e.guideId)}>
                        <BookOpen size={15} /> Explore a regional stop
                      </button>
                    )}
                    <button onClick={() => model.openObservation(e.guideId, e.title)}>
                      Contribute a memory ↗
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
