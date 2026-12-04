import type { Destination } from "../types/destination";

export const featuredDistricts = ["Vijayanagara", "Bagalkote", "Hassan", "Gadag", "Vijayapura"];

export type MapSite = {
  guide: Destination;
  name: string;
  coordinates: [number, number];
  story: string;
  detail: string;
  source: string;
};

// Some guides cover a whole town. Pin the photographed monument within it.
type SiteNotes = Partial<Omit<MapSite, "guide">>;
const sites: Record<string, SiteNotes> = {
  hampi: {
    name: "Vijaya Vittala Temple",
    coordinates: [15.34227, 76.47575],
    detail:
      "Look across the courtyard from the chariot to the pillared halls. The photograph shows the chariot inside this complex.",
    source: "https://vijayanagara.nic.in/en/tourist-place/stone-chariot-hampi/",
  },
  "virupaksha-temple-hampi": {
    name: "Virupaksha Temple",
    detail:
      "From the bazaar, look west toward the tall entrance tower. The street and the temple still share a life through worship and processions.",
  },
  badami: {
    name: "Badami Cave Temples",
    coordinates: [15.91833, 75.68417],
    detail:
      "Look where a pillar meets the ceiling. Both belong to the same rock face from which the hall was carved.",
  },
  pattadakal: {
    name: "Pattadakal Temple Complex",
    detail:
      "Compare the silhouettes of the towers as you walk. Curved and stepped forms stand side by side in this Chalukya temple group.",
  },
  aihole: {
    name: "Durga Temple, Aihole",
    coordinates: [16.020667, 75.88194],
    detail:
      "Follow the curve of the outer passage. Its columns frame a different view of the carved walls at each turn.",
  },
  belur: {
    name: "Chennakeshava Temple, Belur",
    coordinates: [13.16293, 75.86059],
    detail:
      "Start at the base and follow one band around the wall. Then look up to the bracket figures beneath the eaves.",
    source: "https://whc.unesco.org/en/list/1670/",
  },
  shravanabelagola: {
    name: "Vindhyagiri, Shravanabelagola",
    coordinates: [12.854026, 76.484677],
    detail:
      "The tank lies between the two hills. The monolithic figure of Bahubali stands on Vindhyagiri, the larger hill.",
    source: "https://karnatakatourism.org/en/attractions/gommateshwara-monolith/",
  },
  lakkundi: {
    name: "Kasivisvesvara Temple, Lakkundi",
    coordinates: [15.387389, 75.717056],
    detail: "Pause at the doorways to see the layers of ornament that frame each opening.",
  },
  "trikuteshwara-temple": {
    detail:
      "Look closely at the carved stone pillars. The complex remains a place of worship in the heart of Gadag.",
  },
  "gol-gumbaz": {
    detail:
      "Look up from the base of the building to see how the four corner towers frame the great central dome.",
  },
  "ibrahim-rauza": {
    detail:
      "From the space between the two buildings you can compare the slender minarets and carved detailing of the tomb and the mosque.",
  },
};

export function groupMapSites(places: Destination[]) {
  const districts = new Map<string, MapSite[]>();
  // Keep the area guides accessible in search and saved trips. Prefer exact sites on the map.
  const coveredAreas: Record<string, string> = {
    mysuru: "mysuru-palace",
    coorg: "madikeri-fort",
    chikkamagaluru: "baba-budangiri",
  };
  const ids = new Set(places.map((p) => p.id));
  for (const guide of places) {
    if (ids.has(coveredAreas[guide.id])) continue;
    const site = {
      guide,
      name: guide.name,
      coordinates: guide.coordinates,
      story: guide.intro,
      detail: guide.tip,
      source: guide.source,
      ...sites[guide.id],
    };
    const group = districts.get(guide.district) || [];
    group.push(site);
    districts.set(guide.district, group);
  }
  return districts;
}
