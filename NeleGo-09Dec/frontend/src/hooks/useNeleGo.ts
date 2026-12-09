/** State and event handlers: this file connects the UI to /api routes. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Destination } from "../types/destination";
import { canonicalQuery } from "../i18n";
import { stories } from "../data/stories";
export function useNeleGo({ initialDestinations }: { initialDestinations: Destination[] }) {
  const [all, setAll] = useState(initialDestinations);
  function updateVisit(id: string, note: string, reviewedAt: string) {
    const change = (p: Destination) => (p.id === id ? { ...p, statusNote: note, reviewedAt } : p);
    setAll((list) => list.map(change));
    setPlaces((list) => list.map(change));
    setDestination(change);
    setSelected(change);
  }
  const [places, setPlaces] = useState(all),
    [query, setQuery] = useState(""),
    [region, setRegion] = useState("all"),
    [district, setDistrict] = useState("all"),
    [popular, setPopular] = useState(false),
    [category, setCategory] = useState("all"),
    [expanded, setExpanded] = useState(false),
    [loading, setLoading] = useState(false),
    [searchError, setSearchError] = useState("");
  const [saved, setSaved] = useState<string[]>([]),
    [saveBusy, setSaveBusy] = useState<string[]>([]),
    [savedError, setSavedError] = useState(""),
    [savedLoading, setSavedLoading] = useState(true);
  const [modal, setModal] = useState<
      "destination" | "saved" | "observation" | "story" | "about" | "privacy" | null
    >(null),
    [destination, setDestination] = useState<Destination>(all[0]),
    [tab, setTab] = useState("overview"),
    [selected, setSelected] = useState<Destination>(all[0]),
    [story, setStory] = useState(stories[0]);
  const [toast, setToast] = useState(""),
    [mobileMenu, setMobileMenu] = useState(false),
    [scrolled, setScrolled] = useState(false),
    [observationBusy, setObservationBusy] = useState(false),
    [observationError, setObservationError] = useState(""),
    [receipt, setReceipt] = useState("");
  const searchRequest = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Show a temporary message without blocking the visitor.
  function notify(message: string) {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4500);
  }
  // Read this browser’s saved places from the backend.
  async function loadSaved() {
    setSavedLoading(true);
    setSavedError("");
    try {
      const r = await fetch("/api/saved");
      const d = (await r.json()) as { error?: string; ids: string[] };
      if (!r.ok) throw new Error(d.error);
      setSaved(d.ids);
    } catch (e) {
      setSavedError((e as Error).message || "Your saved places couldn’t load.");
    } finally {
      setSavedLoading(false);
    }
  }
  useEffect(() => {
    loadSaved();
    const listener = () => setScrolled(window.scrollY > 45);
    listener();
    window.addEventListener("scroll", listener, { passive: true });
    return () => window.removeEventListener("scroll", listener);
  }, []);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            observer.unobserve(e.target);
          }
        }),
      { threshold: 0.08 },
    );
    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [places]);
  // Ask the backend to filter destinations; ignore stale responses.
  async function search(
    e?: FormEvent,
    cat = category,
    q = query,
    reg = region,
    dist = district,
    picks = popular,
  ) {
    e?.preventDefault();
    const request = ++searchRequest.current;
    setLoading(true);
    setSearchError("");
    setCategory(cat);
    setDistrict(dist);
    setPopular(picks);
    setExpanded(true);
    try {
      const p = new URLSearchParams({
        q: canonicalQuery(q, all, dist),
        category: cat,
        region: reg,
        district: dist,
        popular: String(picks),
      });
      const r = await fetch(`/api/destinations?${p}`);
      if (!r.ok) throw new Error("Search is taking a break. Please try again.");
      const data = (await r.json()) as { destinations: Destination[] };
      if (request === searchRequest.current) {
        setPlaces(data.destinations);
        if (data.destinations.length === 1) setSelected(data.destinations[0]);
      }
    } catch (e) {
      if (request === searchRequest.current) setSearchError((e as Error).message);
    } finally {
      if (request === searchRequest.current) setLoading(false);
    }
    document.getElementById("explore")?.scrollIntoView({ behavior: "smooth" });
  }
  // Fetch a complete guide before opening its dialog.
  async function openDestination(id: string) {
    try {
      const r = await fetch(`/api/destinations/${id}`);
      const data = (await r.json()) as { error?: string; destination: Destination };
      if (!r.ok) throw new Error(data.error);
      setDestination(data.destination);
      setTab("overview");
      setModal("destination");
    } catch {
      notify("That guide couldn’t load. Please try again.");
    }
  }
  // Create or remove a saved place in the PostgreSQL-backed API.
  async function toggleSave(id: string) {
    if (saveBusy.includes(id)) return;
    setSaveBusy((v) => [...v, id]);
    const removing = saved.includes(id);
    try {
      const r = await fetch("/api/saved", {
        method: removing ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinationId: id }),
      });
      const data = (await r.json()) as { error?: string };
      if (!r.ok) throw new Error(data.error);
      setSaved((v) => (removing ? v.filter((x) => x !== id) : [...v, id]));
      notify(
        removing ? "Place removed from your journey." : "A little adventure, saved for later.",
      );
      setSavedError("");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setSaveBusy((v) => v.filter((x) => x !== id));
    }
  }
  // Open a fresh observation form, optionally for a specific place.
  const [tradition, setTradition] = useState("");
  function openObservation(id?: string, topic = "") {
    setTradition(topic);
    setDestination(all.find((d) => d.id === id) || selected);
    setReceipt("");
    setObservationError("");
    setModal("observation");
  }
  // Validate through the backend and display its saved receipt.
  async function submitObservation(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setObservationBusy(true);
    setObservationError("");
    const form = new FormData(e.currentTarget);
    try {
      const r = await fetch("/api/observations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form)),
      });
      const d = (await r.json()) as { error?: string; id: string };
      if (!r.ok) throw new Error(d.error);
      setReceipt(d.id);
    } catch (e) {
      setObservationError((e as Error).message);
    } finally {
      setObservationBusy(false);
    }
  }
  // Download readable travel notes for the selected destinations.
  function exportJourney() {
    const stops = all.filter((d) => saved.includes(d.id));
    const content = [
      "NeleGo — My Karnataka journey",
      "",
      ...stops.flatMap((d, i) => [
        `${i + 1}. ${d.name} · ${d.district}`,
        d.tagline,
        `Best season: ${d.season}`,
        `Suggested stay: ${d.duration}`,
        `Try: ${d.food.map((f) => f.name).join(", ")}`,
        `Travel gently: ${d.care}`,
        `Official visitor information: ${d.source}`,
        "",
      ]),
      "Travel information reviewed 8 November 2026. Check current access with the official source before leaving.",
    ];
    const blob = new Blob([content.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-nelego-journey.txt";
    a.click();
    URL.revokeObjectURL(url);
    notify("Your Karnataka notes are ready to take along.");
  }
  const shown = expanded ? places : places.slice(0, 4);
  const [stayFocusKey, setStayFocusKey] = useState(0);
  function showChatStays(id: string) {
    const place = all.find((item) => item.id === id);
    if (!place) return;
    setSelected(place);
    setStayFocusKey((key) => key + 1);
    document.getElementById("stays-title")?.focus({ preventScroll: true });
    document.getElementById("stays")?.scrollIntoView();
  }

  return {
    updateVisit,
    all,
    places,
    setPlaces,
    query,
    setQuery,
    region,
    setRegion,
    district,
    popular,
    category,
    setCategory,
    expanded,
    setExpanded,
    loading,
    setLoading,
    searchError,
    setSearchError,
    saved,
    setSaved,
    saveBusy,
    setSaveBusy,
    savedError,
    setSavedError,
    savedLoading,
    setSavedLoading,
    modal,
    setModal,
    destination,
    setDestination,
    tab,
    setTab,
    selected,
    setSelected,
    story,
    setStory,
    toast,
    setToast,
    mobileMenu,
    setMobileMenu,
    scrolled,
    setScrolled,
    tradition,
    observationBusy,
    setObservationBusy,
    observationError,
    setObservationError,
    receipt,
    setReceipt,
    searchRequest,
    toastTimer,
    notify,
    loadSaved,
    search,
    openDestination,
    toggleSave,
    openObservation,
    submitObservation,
    exportJourney,
    stayFocusKey,
    showChatStays,
    shown,
  };
}
export type AppModel = ReturnType<typeof useNeleGo>;
