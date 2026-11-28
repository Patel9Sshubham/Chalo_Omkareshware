import Listing from "../models/Listing.js";

const EARTH_KM = 6371;
const toRad = (deg) => (deg * Math.PI) / 180;

/** Straight-line distance between two {lat,lng} points, in kilometres. */
export function haversineKm(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(x)));
}

const validPoint = (p) =>
  p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

// ---- map lookup (OpenStreetMap Nominatim), cached so the same place is never looked up twice
const geocodeCache = new Map();
let lastLookupAt = 0;

// A box around Omkareshwar so "Bus Stand" never resolves to a bus stand in another city.
const SERVICE_BOX = process.env.GEOCODE_VIEWBOX || "75.7,22.6,76.6,21.9";

async function lookup(query) {
  if (geocodeCache.has(query)) return geocodeCache.get(query);

  // Nominatim's usage policy allows one request per second.
  const wait = 1100 - (Date.now() - lastLookupAt);
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastLookupAt = Date.now();

  let point = null;
  try {
    const url =
      "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in" +
      `&viewbox=${SERVICE_BOX}&q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: { "User-Agent": process.env.GEOCODE_USER_AGENT || "ChaloOmkareshwar/1.0" },
      signal: AbortSignal.timeout(5000)
    });
    if (response.ok) {
      const rows = await response.json();
      if (rows?.[0]) point = { lat: Number(rows[0].lat), lng: Number(rows[0].lon) };
    }
  } catch {
    /* a failed lookup just means we fall back to a wider driver search */
  }

  if (geocodeCache.size > 500) geocodeCache.clear();
  geocodeCache.set(query, point);
  return point;
}

/**
 * Works out where a pickup is, in this order:
 *   1. the rider's own GPS position (most accurate),
 *   2. a listing with the same name that has coordinates set by the admin,
 *   3. a map lookup of the typed address near Omkareshwar.
 * Returns null when none of them can place it.
 */
export async function resolvePickupCoords(booking) {
  const own = booking.pickupLocation;
  if (validPoint(own) && own.lat !== null) return { lat: own.lat, lng: own.lng, source: "rider_gps" };

  const text = String(booking.pickup || "").trim();
  if (!text) return null;

  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const listing = await Listing.findOne({
    name: new RegExp(`^${escaped}$`, "i"),
    latitude: { $ne: null },
    longitude: { $ne: null }
  })
    .select("latitude longitude")
    .lean();
  if (listing) return { lat: listing.latitude, lng: listing.longitude, source: "listing" };

  for (const query of [`${text}, Omkareshwar, Madhya Pradesh`, text]) {
    const found = await lookup(query);
    if (found) return { ...found, source: "map_lookup" };
  }
  return null;
}
