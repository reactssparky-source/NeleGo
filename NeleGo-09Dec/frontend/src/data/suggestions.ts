import dictionary from "./kannada.json" with { type: "json" };
const localName = (s: string) => (dictionary as Record<string, string>)[s] || s;
import type { Destination } from "../types/destination";
export type Suggestion = {
  label: string;
  detail: string;
  query: string;
  district: string;
  keys: string[];
};
const clean = (s: string) =>
  s
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
export function searchIndex(all: Destination[], region: string) {
  const options: Suggestion[] = [];
  const districts = new Map<string, Destination[]>();
  for (const p of all) {
    if (region !== "all" && p.region !== region) continue;
    if (!districts.has(p.district)) districts.set(p.district, []);
    districts.get(p.district)!.push(p);
    options.push({
      label: p.name,
      detail: p.district + " · " + p.categoryLabel,
      query: p.name,
      district: "all",
      keys: [p.name, localName(p.name), p.kannada, ...p.aliases].map(clean).filter(Boolean),
    });
  }
  for (const [name, places] of districts) {
    options.push({
      label: name,
      detail: "District · " + places.length + (places.length === 1 ? " guide" : " guides"),
      query: name,
      district: places[0].districtId,
      keys: [clean(name), clean(localName(name))],
    });
  }
  return options;
}

// Distance to a prefix, allowing a swapped pair of adjacent letters as one mistake.
function prefixDistance(q: string, target: string, limit: number) {
  if (target.length < q.length - limit) return Infinity;
  const end = Math.min(q.length + limit, target.length);
  let previous = Array.from({ length: end + 1 }, (_, i) => i),
    older = previous;
  for (let i = 1; i <= q.length; i++) {
    const row = [i];
    for (let j = 1; j <= end; j++) {
      let score = Math.min(
        previous[j] + 1,
        row[j - 1] + 1,
        previous[j - 1] + Number(q[i - 1] !== target[j - 1]),
      );
      if (i >= 2 && j >= 2 && q[i - 1] === target[j - 2] && q[i - 2] === target[j - 1])
        score = Math.min(score, older[j - 2] + 1);
      row.push(score);
    }
    if (Math.min(...row) > limit) return Infinity;
    older = previous;
    previous = row;
  }
  return Math.min(...previous.slice(Math.max(1, q.length - limit)));
}
export function suggest(index: Suggestion[], input: string) {
  const q = clean(input);
  if (!q) return [];
  const limit = q.length < 4 ? 0 : q.length < 5 ? 1 : 2;
  const hits = index
    .map((entry) => {
      let score = Infinity;
      for (const [i, key] of entry.keys.entries()) {
        const alias = i > 0 ? 3 : 0;
        if (key === q) score = Math.min(score, alias);
        else if (key.startsWith(q)) score = Math.min(score, 1 + alias);
        else if (key.includes(" " + q) || (key.includes(q) && q.length >= 4))
          score = Math.min(score, 5 + alias);
        else if (limit && score > 9 && (key[0] === q[0] || q.length >= 6)) {
          const distance = prefixDistance(q, key, limit);
          if (distance <= limit) score = Math.min(score, 10 + distance + alias);
        }
      }
      if (entry.district === "all" && clean(entry.detail.split(" · ")[0]).startsWith(q))
        score = Math.min(score, 7);
      return { ...entry, score, correction: score >= 10 };
    })
    .filter((entry) => Number.isFinite(entry.score));
  const ranked = hits.some((s) => !s.correction) ? hits.filter((s) => !s.correction) : hits;
  return ranked
    .sort(
      (a, b) =>
        a.score - b.score || a.label.length - b.label.length || a.label.localeCompare(b.label),
    )
    .slice(0, 6);
}
