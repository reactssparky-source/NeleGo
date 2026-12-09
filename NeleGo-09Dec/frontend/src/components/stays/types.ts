export type StayKind = "resort" | "hotel" | "homestay" | "rooms" | "pg";
export type StaySpot = { label: string; coordinates: [number, number] };
export type StayOffer = {
  provider: string;
  total: number;
  currency: "INR";
  taxes: "included" | "extra" | "unknown";
  rating: { score: number; scale: number; count: number } | null;
  url: string;
  checkedAt: string;
  room: string;
  cancellation: string;
  meals: string;
};
export type Stay = {
  id: string;
  name: string;
  kind: StayKind;
  coordinates: [number, number];
  distanceKm: number;
  address: string;
  website: string | null;
  facilities?: string[];
  phone?: string | null;
  contactUrl?: string;
  source: string;
  sourceUrl: string;
  offers: StayOffer[];
};
export type StaySearch = {
  checkin: string;
  checkout: string;
  adults: number;
  rooms: number;
  radius: number;
  minPrice?: string;
  maxPrice?: string;
};
export type StayResponse = {
  search: StaySearch & { lat: number; lng: number; nights: number; label: string };
  properties: Stay[];
  filters: { kind: StayKind | "all" };
  providers: {
    id: string;
    name: string;
    domain: string;
    home: string;
    status: "ok" | "error" | "not_connected";
  }[];
  map: {
    status: "ok" | "stale" | "error" | "not_requested";
    collectedAt: string | null;
    snapshotDate?: string | null;
    attribution: string;
    url: string;
  };
  checkedAt: string;
  warnings: string[];
};
