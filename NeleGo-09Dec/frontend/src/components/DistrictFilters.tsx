import { tr } from "../i18n";
import { useEffect, useState } from "react";
import type { AppModel } from "../hooks/useNeleGo";
type District = {
  id: string;
  name: string;
  description: string;
  destinationCount: number;
  source: string;
};
export default function DistrictFilters({ model: m }: { model: AppModel }) {
  const [districts, setDistricts] = useState<District[]>([]),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    fetch("/api/districts", { signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const x = await r.json();
        if (!c.signal.aborted) setDistricts(x.districts);
      })
      .catch(() => {
        if (!c.signal.aborted) setError("Couldn’t load district guides.");
      });
    return () => c.abort();
  }, [attempt]);
  const active = districts.find((d) => d.id === m.district);
  const types = Array.from(new Set(m.all.flatMap((p) => p.types))).sort();
  return (
    <div className="district-controls">
      <div className="tour-fields">
        <label>
          {" "}
          {tr("District")}{" "}
          <select
            value={m.district}
            onChange={(e) =>
              m.search(undefined, m.category, m.query, m.region, e.target.value, m.popular)
            }
          >
            <option value="all">{tr("All districts")}</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {tr(d.name)} ({d.destinationCount})
              </option>
            ))}
          </select>
        </label>
        <label>
          {" "}
          {tr("Attraction type")}{" "}
          <select
            value={types.includes(m.category) ? m.category : "all"}
            onChange={(e) => m.search(undefined, e.target.value)}
          >
            <option value="all">{tr("All attraction types")}</option>
            {types.map((t) => (
              <option key={t} value={t}>
                {tr(t.replaceAll("-", " "))}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-check">
          <input
            type="checkbox"
            checked={m.popular}
            onChange={(e) =>
              m.search(undefined, m.category, m.query, m.region, m.district, e.target.checked)
            }
          />{" "}
          {tr("Editors’ popular picks")}{" "}
        </label>
      </div>
      {active && (
        <p>
          {active.description}{" "}
          <a href={active.source} target="_blank" rel="noreferrer">
            {" "}
            {tr("District visitor guide ↗")}{" "}
          </a>
        </p>
      )}
      {error && (
        <p role="status">
          {error} <button onClick={() => setAttempt((v) => v + 1)}>{tr("Try again")}</button>
        </p>
      )}
    </div>
  );
}
