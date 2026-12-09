import { tr } from "./i18n";
/** Browser entry point. Load the catalog once before rendering the homepage. */
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import CreditsPage from "./CreditsPage";
import type { Destination } from "./types/destination";
import "./styles/index.css";

function HomeLoader() {
  const [destinations, setDestinations] = useState<Destination[] | null>(null);
  const [error, setError] = useState("");

  async function loadCatalog() {
    setError("");
    try {
      const response = await fetch("/api/destinations");
      if (!response.ok) throw new Error("The destination guide could not load.");
      const data = await response.json();
      if (!Array.isArray(data.destinations) || !data.destinations.length) {
        throw new Error("The destination catalog is empty.");
      }
      setDestinations(data.destinations);
    } catch {
      setError("Couldn’t reach the guide. Check that the backend is running, then try again.");
    }
  }

  useEffect(() => {
    loadCatalog();
  }, []);
  if (destinations) return <App destinations={destinations} />;

  return (
    <main className="startup-screen">
      <section>
        <h1>NeleGo</h1>
        <p>{error || "A little closer to Karnataka…"}</p>
        {error && (
          <button className="button dark" onClick={loadCatalog}>
            {" "}
            {tr("Try again")}{" "}
          </button>
        )}
      </section>
    </main>
  );
}

const page = window.location.pathname === "/credits" ? <CreditsPage /> : <HomeLoader />;
createRoot(document.getElementById("root")!).render(page);
