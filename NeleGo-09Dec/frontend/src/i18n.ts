import { useSyncExternalStore } from "react";
import translations from "./data/kannada.json";
import summaries from "./data/kannada-guides.json";
import type { Destination } from "./types/destination";
const dictionary: Record<string, string> = translations;
const descriptions: Record<string, string> = summaries;
const listeners = new Set<() => void>();
export let kn = false;
try {
  kn = localStorage.getItem("nelego.language") === "kn";
} catch {}
document.documentElement.lang = kn ? "kn" : "en";
export function changeLanguage() {
  kn = !kn;
  document.documentElement.lang = kn ? "kn" : "en";
  try {
    localStorage.setItem("nelego.language", document.documentElement.lang);
  } catch {}
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export function useLanguage() {
  return useSyncExternalStore(subscribe, () => kn);
}
export const t = (en: string, kannada: string) => (kn ? kannada : en);
export const tr = (s: string) => (kn && Object.hasOwn(dictionary, s) ? dictionary[s] : s);
export const brief = (p: Destination) =>
  kn && descriptions[p.id] ? descriptions[p.id] : p.tagline;

// API filters keep their canonical English keys even when the display language changes.
export function canonicalQuery(raw: string, places: Destination[], districtId: string) {
  const q = raw.trim();
  if (!/[\u0C80-\u0CFF]/.test(q)) return q;
  const district = places.find((p) => p.districtId === districtId && dictionary[p.district] === q);
  if (district) return district.district;
  return (
    places.find((p) => dictionary[p.name] === q)?.name ??
    places.find((p) => dictionary[p.district] === q)?.district ??
    q
  );
}
