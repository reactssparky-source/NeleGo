import { tr } from "../i18n";
import { ArrowUpRight } from "lucide-react";
const sections = [
  [
    "Digital Heritage Portal",
    "Explore the history and architecture of monuments, then record what needs care.",
    "heritage",
  ],
  [
    "Cultural Information Portal",
    "Discover regional arts, oral traditions, languages, literature, festivals and food.",
    "living-heritage",
  ],
  ["Smart Tourism Platform", "Choose a stay and plan a journey between places.", "stays"],
  ["GIS-based Information System", "Use map pins, radius searches and driving routes.", "map"],
  [
    "AI-powered Recommendation System",
    "Ask NeleGo AI for a personal itinerary or ideas that fit your budget.",
    "ai",
  ],
  [
    "Digital Knowledge Repository",
    "Search destination records and source links across all 31 districts.",
    "explore",
  ],
];
export default function PortalIndex({ close }: { close?: () => void }) {
  return (
    <nav className="portal-index" aria-label="NeleGo sections">
      {sections.map(([title, copy, target]) => (
        <button
          key={target}
          onClick={() => {
            close?.();
            requestAnimationFrame(() => {
              if (target === "ai")
                document.querySelector<HTMLButtonElement>(".travel-chat-launch")?.click();
              else document.getElementById(target)?.scrollIntoView({ block: "start" });
            });
          }}
        >
          <strong>
            {tr(title)}
            <ArrowUpRight size={16} />
          </strong>
          <span>{tr(copy)}</span>
        </button>
      ))}
    </nav>
  );
}
