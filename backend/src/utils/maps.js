import Listing from "../models/Listing.js";
import { haversineKm } from "./geo.js";

/**
 * Place search, reverse lookup and road routing for the ride booking screen.
 *   - Place suggestions and reverse lookup: Photon (OpenStreetMap data), which understands
 *     partial words ("ind" finds Indore).
 *   - Road distance and route line: OSRM public routing server.
 * Results are cached, and every call has a short timeout so a slow map service never
 * stops a booking: routing falls back to a straight-line estimate.
 */
const PHOTON = (process.env.PHOTON_URL || "https://photon.komoot.io").replace(/\/+$/, "");
const OSRM = (process.env.OSRM_URL || "https://router.project-osrm.org").replace(/\/+$/, "");
const UA = process.env.GEOCODE_USER_AGENT || "ChaloOmkareshwar/1.0";

// Centre of Omkareshwar: nearby places are ranked first when the rider's own position is unknown.
const HOME = { lat: 22.2456, lng: 76.1508 };

const cache = new Map();
function remember(key, value, ttlMs) {
  if (cache.size > 800) cache.clear();
  cache.set(key, { value, until: Date.now() + ttlMs });
  return value;
}
function recall(key) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  cache.delete(key);
  return undefined;
}

const validPoint = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

async function getJson(url, timeoutMs = 6000) {
  const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function labelFor(properties = {}) {
  const parts = [properties.name, properties.street && !properties.name ? properties.street : null, properties.district || properties.city || properties.county, properties.state]
    .filter(Boolean)
    .filter((part, index, all) => all.indexOf(part) === index);
  return parts.join(", ");
}

/** Suggestions for what the rider is typing. The rider's position (if known) ranks nearby places first. */
export async function suggestPlaces(query, near = {}) {
  const q = String(query || "").trim().slice(0, 80);
  if (q.length < 2) return [];

  const bias = validPoint(near.lat, near.lng) ? near : HOME;
  const key = `s|${q.toLowerCase()}|${bias.lat.toFixed(2)}|${bias.lng.toFixed(2)}`;
  const cached = recall(key);
  if (cached) return cached;

  const results = [];

  // Places added by the admin (hotels, temples, ghats...) that have exact coordinates.
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const own = await Listing.find({ name: new RegExp(`(^|\\s)${escaped}`, "i"), latitude: { $ne: null }, longitude: { $ne: null } })
    .select("name location latitude longitude type")
    .limit(4)
    .lean();
  for (const item of own) {
    results.push({ label: `${item.name}${item.location ? `, ${item.location}` : ""}`, name: item.name, lat: item.latitude, lng: item.longitude, kind: item.type, source: "listing" });
  }

  const seenNames = new Set();
  let mapFailed = false;
  const NOMINATIM = (process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org").replace(/\/+$/, "");
  const fromPhoton = async () => {
    const url = `${PHOTON}/api/?q=${encodeURIComponent(q)}&limit=8&lang=en&lat=${bias.lat}&lon=${bias.lng}&location_bias_scale=0.5`;
    let data;
    try {
      data = await getJson(url);
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
      data = await getJson(url); // the public Photon server answers 503 now and then
    }
    for (const feature of data.features || []) {
      const p = feature.properties || {};
      if (p.countrycode && p.countrycode !== "IN") continue;
      // A whole country or state is not a place you can be picked up from or dropped at.
      if (["country", "state"].includes(p.type)) continue;
      const dedupeKey = `${p.name || ""}|${p.state || ""}`.toLowerCase();
      if (seenNames.has(dedupeKey)) continue;
      seenNames.add(dedupeKey);
      const [lng, lat] = feature.geometry?.coordinates || [];
      if (!validPoint(lat, lng)) continue;
      const label = labelFor(p);
      if (!label || results.some((r) => r.label.toLowerCase() === label.toLowerCase())) continue;
      results.push({ label, name: p.name || label.split(",")[0], lat, lng, kind: p.osm_value || p.type || "place", source: "map" });
    }
  };
  try {
    await fromPhoton();
  } catch {
    mapFailed = true;
  }

  // Photon down or empty: ask Nominatim (OpenStreetMap's own search) instead.
  if (mapFailed || results.length === 0) {
    try {
      const rows = await getJson(`${NOMINATIM}/search?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=8&countrycodes=in&viewbox=${bias.lng - 1.5},${bias.lat + 1.5},${bias.lng + 1.5},${bias.lat - 1.5}`, 8000);
      for (const row of rows) {
        const lat = Number(row.lat);
        const lng = Number(row.lon);
        if (!validPoint(lat, lng) || !row.name) continue;
        if (["country", "state"].includes(row.type)) continue;
        const a = row.address || {};
        const label = [row.name, a.city || a.town || a.village || a.county, a.state].filter(Boolean).filter((part, index, all) => all.indexOf(part) === index).join(", ");
        if (results.some((r) => r.label.toLowerCase() === label.toLowerCase())) continue;
        results.push({ label, name: row.name, lat, lng, kind: row.type || "place", source: "map" });
      }
      mapFailed = false;
    } catch {
      /* the admin's own places are still returned */
    }
  }

  // A failed lookup is not remembered, so the next keystroke tries again instead of showing nothing for minutes.
  const final = results.slice(0, 8);
  return mapFailed && final.length === 0 ? final : remember(key, final, 5 * 60 * 1000);
}

/** Turns a map position into a readable address (used when the rider drags the pin). */
export async function reversePlace(lat, lng) {
  if (!validPoint(lat, lng)) return null;
  const key = `r|${lat.toFixed(4)}|${lng.toFixed(4)}`;
  const cached = recall(key);
  if (cached !== undefined) return cached;

  let label = null;
  try {
    const data = await getJson(`${PHOTON}/reverse?lon=${lng}&lat=${lat}&lang=en`);
    const p = data.features?.[0]?.properties;
    if (p) label = labelFor({ ...p, name: p.name || p.street });
  } catch {
    /* the rider can still confirm the pin without a label */
  }
  return remember(key, label, 30 * 60 * 1000);
}

/** Road distance, time and the line to draw between two points. */
export async function routeBetween(from, to) {
  if (!validPoint(from?.lat, from?.lng) || !validPoint(to?.lat, to?.lng)) return null;

  const key = `d|${from.lat.toFixed(4)},${from.lng.toFixed(4)}|${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
  const cached = recall(key);
  if (cached) return cached;

  try {
    const url = `${OSRM}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=simplified&geometries=geojson`;
    const data = await getJson(url, 7000);
    const route = data.routes?.[0];
    if (route) {
      return remember(
        key,
        {
          distanceKm: Math.round((route.distance / 1000) * 10) / 10,
          timeMinutes: Math.max(1, Math.round(route.duration / 60)),
          geometry: route.geometry.coordinates.map(([lng, lat]) => [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5]),
          source: "road"
        },
        60 * 60 * 1000
      );
    }
  } catch {
    /* fall through to the straight-line estimate */
  }

  const km = haversineKm(from, to) * 1.35; // roads are rarely straight
  return {
    distanceKm: Math.round(km * 10) / 10,
    timeMinutes: Math.max(1, Math.round((km / 25) * 60)),
    geometry: [
      [from.lat, from.lng],
      [to.lat, to.lng]
    ],
    source: "estimate"
  };
}
