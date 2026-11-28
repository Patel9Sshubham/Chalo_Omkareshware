import Listing from "../models/Listing.js";
import { haversineKm } from "./geo.js";

/**
 * "What is around here?" for a visitor: places to visit, places to stay, places to eat.
 *
 *  1. Partner listings (added by the admin, with real ratings) come first. A listing with exact
 *     coordinates gets a real distance; one without is still shown when the visitor is around
 *     Omkareshwar, but without a distance.
 *  2. Everything else comes from OpenStreetMap (Overpass). OSM has no star ratings, so the order is
 *     "most complete listing, then nearest": a place with a website, phone, opening hours, a
 *     Wikipedia page or a star class ranks above a bare pin. Nothing here is invented.
 * If the map service is down, the partner results are still returned and the response says so.
 */
const HOME = { lat: 22.2456, lng: 76.1508 };
const OVERPASS = (process.env.OVERPASS_URLS || "https://overpass-api.de/api/interpreter,https://overpass.kumi.systems/api/interpreter,https://overpass.private.coffee/api/interpreter")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean);
const UA = process.env.GEOCODE_USER_AGENT || "ChaloOmkareshwar/1.0";
const RADIUS_M = Number(process.env.DISCOVER_RADIUS_M || 10000);
const NOMINATIM = (process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org").replace(/\/+$/, "");
const PHOTON = (process.env.PHOTON_URL || "https://photon.komoot.io").replace(/\/+$/, "");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const cache = new Map();
const remember = (key, value, ms) => {
  if (cache.size > 300) cache.clear();
  cache.set(key, { value, until: Date.now() + ms });
  return value;
};
const recall = (key) => {
  const hit = cache.get(key);
  return hit && hit.until > Date.now() ? hit.value : undefined;
};

const validPoint = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
const directions = (lat, lng) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

const PARTNER_CATEGORY = { temple: "places", hotel: "hotels", dharamshala: "hotels", restaurant: "restaurants" };
const PARTNER_PATH = { temple: "/temples", hotel: "/hotels", dharamshala: "/hotels", restaurant: "/restaurants" };
const PARTNER_KIND = { temple: "Temple / sight", hotel: "Hotel", dharamshala: "Dharamshala", restaurant: "Restaurant" };

async function partnerListings(center) {
  const listings = await Listing.find({ type: { $in: Object.keys(PARTNER_CATEGORY) } })
    .select("type name slug distanceFromTemple location address rating imageUrl contactNumber website cuisineType openingTime closingTime priceRange averageCost latitude longitude description")
    .lean();
  const nearHome = haversineKm(center, HOME) <= 25;
  const out = { places: [], hotels: [], restaurants: [] };

  for (const item of listings) {
    const located = Number.isFinite(item.latitude) && Number.isFinite(item.longitude);
    const distanceKm = located ? haversineKm(center, { lat: item.latitude, lng: item.longitude }) : null;
    if (located ? distanceKm > RADIUS_M / 1000 : !nearHome) continue;

    out[PARTNER_CATEGORY[item.type]].push({
      id: `partner-${item._id}`,
      partner: true,
      name: item.name,
      kind: PARTNER_KIND[item.type],
      rating: item.rating || null,
      lat: located ? item.latitude : null,
      lng: located ? item.longitude : null,
      distanceKm: distanceKm === null ? null : Math.round(distanceKm * 10) / 10,
      address: item.address || item.location || "",
      phone: item.contactNumber || "",
      website: item.website || "",
      openingHours: item.openingTime ? `${item.openingTime}${item.closingTime ? ` - ${item.closingTime}` : ""}` : "",
      cuisine: item.cuisineType || "",
      priceNote: item.priceRange || item.averageCost || "",
      // Free text from the admin ("200 m"); only meaningful if it has a number, and it is measured from the temple, not from the visitor.
      distanceNote: !located && /\d/.test(item.distanceFromTemple || "") ? `${String(item.distanceFromTemple).trim()} from Omkareshwar temple` : "",
      image: item.imageUrl || "",
      detailPath: `${PARTNER_PATH[item.type]}/${item.slug || item._id}`,
      directionsUrl: located ? directions(item.latitude, item.longitude) : `https://www.google.com/maps/search/${encodeURIComponent(`${item.name} ${item.location || "Omkareshwar"}`)}`
    });
  }
  return out;
}

// ---- OpenStreetMap ---------------------------------------------------------------------------------

function overpassQuery(center, radius) {
  const a = `(around:${radius},${center.lat},${center.lng})`;
  return `[out:json][timeout:20];(
nwr${a}["name"]["tourism"~"^(attraction|viewpoint|museum|gallery|zoo|theme_park|picnic_site)$"];
nwr${a}["name"]["amenity"="place_of_worship"];
nwr${a}["name"]["historic"];
nwr${a}["name"]["natural"~"^(waterfall|peak|beach|spring|cave_entrance)$"];
nwr${a}["name"]["tourism"~"^(hotel|guest_house|hostel|motel|resort|apartment)$"];
nwr${a}["name"]["amenity"~"^(restaurant|cafe|fast_food|food_court)$"];
);out center tags 400;`;
}

async function askOverpass(query) {
  // The public servers are often busy, so all of them are asked at once and the first answer wins.
  return Promise.any(
    OVERPASS.map(async (url) => {
      const response = await fetch(url, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!Array.isArray(data.elements)) throw new Error("bad response");
      return data.elements;
    })
  );
}

function classify(tags) {
  if (/^(hotel|guest_house|hostel|motel|resort|apartment)$/.test(tags.tourism || "")) {
    const label = { hotel: "Hotel", guest_house: "Guest house", hostel: "Hostel", motel: "Motel", resort: "Resort", apartment: "Stay" }[tags.tourism];
    return { category: "hotels", kind: label };
  }
  if (/^(restaurant|cafe|fast_food|food_court)$/.test(tags.amenity || "")) {
    const label = { restaurant: "Restaurant", cafe: "Cafe", fast_food: "Fast food", food_court: "Food court" }[tags.amenity];
    return { category: "restaurants", kind: label };
  }
  if (tags.amenity === "place_of_worship") {
    const religion = { hindu: "Hindu temple", jain: "Jain temple", muslim: "Mosque", christian: "Church", sikh: "Gurudwara", buddhist: "Buddhist temple" }[tags.religion];
    return { category: "places", kind: religion || "Place of worship" };
  }
  if (tags.tourism === "viewpoint") return { category: "places", kind: "Viewpoint" };
  if (/^(park|garden|nature_reserve)$/.test(tags.leisure || "")) return { category: "places", kind: tags.leisure === "garden" ? "Garden" : "Park" };
  if (tags.tourism === "museum" || tags.tourism === "gallery") return { category: "places", kind: "Museum" };
  if (tags.natural) return { category: "places", kind: "Nature" };
  if (tags.historic) return { category: "places", kind: "Historic site" };
  if (tags.tourism) return { category: "places", kind: "Attraction" };
  return null;
}

function completeness(tags, category) {
  let score = 0;
  if (tags.wikipedia || tags.wikidata) score += 4;
  if (tags.website || tags["contact:website"]) score += 1.5;
  if (tags.phone || tags["contact:phone"]) score += 1;
  if (tags.opening_hours) score += 1;
  if (tags.image || tags.wikimedia_commons) score += 1;
  if (category === "hotels" && tags.stars) score += 1 + Number(tags.stars) * 0.5;
  if (category === "restaurants" && tags.cuisine) score += 1;
  if (category === "places") {
    if (tags.tourism === "attraction" || tags.tourism === "viewpoint") score += 2;
    if (tags.historic) score += 1;
  }
  return score;
}

function fromOsm(elements, center) {
  const out = { places: [], hotels: [], restaurants: [] };
  const seen = new Set();
  for (const element of elements) {
    const tags = element.tags || {};
    const name = (tags["name:en"] || tags.name || "").trim();
    const lat = element.lat ?? element.center?.lat;
    const lng = element.lon ?? element.center?.lon;
    const type = classify(tags);
    if (!name || !type || !validPoint(lat, lng)) continue;

    const dedupe = `${name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);

    const distanceKm = haversineKm(center, { lat, lng });
    const address = [tags["addr:street"], tags["addr:suburb"] || tags["addr:city"] || tags["addr:district"]].filter(Boolean).join(", ");
    out[type.category].push({
      id: `osm-${element.type}-${element.id}`,
      partner: false,
      name,
      kind: type.kind,
      rating: null,
      lat,
      lng,
      distanceKm: Math.round(distanceKm * 10) / 10,
      address,
      phone: tags.phone || tags["contact:phone"] || "",
      website: tags.website || tags["contact:website"] || "",
      openingHours: tags.opening_hours || "",
      cuisine: tags.cuisine ? String(tags.cuisine).replace(/;/g, ", ").replace(/_/g, " ") : "",
      stars: tags.stars ? Number(tags.stars) || null : null,
      score: completeness(tags, type.category) - distanceKm * 0.6,
      directionsUrl: directions(lat, lng)
    });
  }
  for (const list of Object.values(out)) list.sort((a, b) => b.score - a.score);
  return out;
}

/** A box (min lon, min lat, max lon, max lat) around the centre, about `km` kilometres each way. */
function boxAround(center, km) {
  const dLat = km / 111;
  const dLng = km / (111 * Math.max(0.2, Math.cos((center.lat * Math.PI) / 180)));
  return { minLng: center.lng - dLng, minLat: center.lat - dLat, maxLng: center.lng + dLng, maxLat: center.lat + dLat };
}

async function getJson(url, ms = 10000) {
  const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(ms) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/**
 * Restaurants and places to stay from Nominatim (OpenStreetMap's search). It answers category words
 * ("restaurant", "hotel") inside a box, and it must not be called more than once a second.
 */
async function nominatimElements(center) {
  const box = boxAround(center, 11);
  const view = `${box.minLng},${box.maxLat},${box.maxLng},${box.minLat}`;
  const elements = [];
  for (const term of ["restaurant", "cafe", "hotel", "guest house", "lodge"]) {
    try {
      const rows = await getJson(`${NOMINATIM}/search?q=${encodeURIComponent(term)}&viewbox=${view}&bounded=1&format=jsonv2&limit=40&extratags=1`, 12000);
      for (const row of rows) {
        if (!row.name) continue;
        // Student and company hostels are not places a visitor can book.
        if (row.type === "hostel" && /boys|girls|ladies|student|college|university|iet|nit\b|iit\b/i.test(row.name)) continue;
        elements.push({ type: row.osm_type || "node", id: row.osm_id, lat: Number(row.lat), lon: Number(row.lon), tags: { name: row.name, [row.category || row.class]: row.type, ...(row.extratags || {}) } });
      }
    } catch {
      /* one term failing should not lose the others */
    }
    await sleep(1100);
  }
  return elements;
}

/**
 * Places to visit from Photon, using the words Indian places are usually named with
 * (mandir, ghat, fort...). Photon filters by box, so only results around the visitor come back.
 */
async function photonElements(center) {
  const box = boxAround(center, 14);
  const bbox = `${box.minLng},${box.minLat},${box.maxLng},${box.maxLat}`;
  const terms = ["temple", "mandir", "ghat", "mahadev", "fort", "palace", "park", "lake", "museum", "garden", "dham", "mata", "dargah", "church"];
  const rows = await Promise.allSettled(
    terms.map(async (term) => {
      const url = `${PHOTON}/api/?q=${encodeURIComponent(term)}&bbox=${bbox}&limit=20&lang=en&lat=${center.lat}&lon=${center.lng}`;
      try {
        return await getJson(url, 10000);
      } catch {
        await sleep(600);
        return getJson(url, 10000); // Photon sometimes answers 503 once
      }
    })
  );
  const elements = [];
  for (const result of rows) {
    if (result.status !== "fulfilled") continue;
    for (const feature of result.value.features || []) {
      const p = feature.properties || {};
      const [lng, lat] = feature.geometry?.coordinates || [];
      if (!p.name || !p.osm_key || !validPoint(lat, lng)) continue;
      elements.push({ type: { N: "node", W: "way", R: "relation" }[p.osm_type] || "node", id: p.osm_id, lat, lon: lng, tags: { name: p.name, [p.osm_key]: p.osm_value } });
    }
  }
  return elements;
}

async function fallbackElements(center) {
  const [stay, visit] = await Promise.allSettled([nominatimElements(center), photonElements(center)]);
  return [...(stay.status === "fulfilled" ? stay.value : []), ...(visit.status === "fulfilled" ? visit.value : [])];
}

async function mapPlaces(center) {
  const key = `osm|${center.lat.toFixed(2)}|${center.lng.toFixed(2)}`;
  const hit = recall(key);
  if (hit) return hit;
  // Overpass gives the fullest picture but its public servers are often busy. If it has not answered
  // within a couple of seconds the search-based sources start as well, and whichever has data is used.
  const overpass = askOverpass(overpassQuery(center, RADIUS_M)).then((elements) => ({ elements, source: "overpass" }));
  overpass.catch(() => {});
  const slowStart = Promise.race([overpass.catch(() => null), sleep(2500).then(() => "slow")]);
  let elements = null;
  try {
    const first = await slowStart;
    if (first && first !== "slow") elements = first.elements;
    else {
      const fallback = fallbackElements(center);
      const winner = await Promise.any([overpass, fallback.then((list) => (list.length ? { elements: list, source: "search" } : Promise.reject(new Error("empty"))))]);
      elements = winner.elements;
    }
  } catch {
    elements = null;
  }
  if (!elements) {
    // Don't hammer services that just failed: remember the failure briefly.
    return remember(key, { places: [], hotels: [], restaurants: [], available: false }, 60 * 1000);
  }
  return remember(key, { ...fromOsm(elements, center), available: true }, 30 * 60 * 1000);
}

export async function discoverNearby({ lat, lng, limit = 15, partnerOnly = false }) {
  const center = { lat, lng };
  // partnerOnly answers instantly (no map service involved); the screen then asks again for the full list.
  const [partner, osm] = await Promise.all([
    partnerListings(center),
    partnerOnly ? { places: [], hotels: [], restaurants: [], available: null } : mapPlaces(center)
  ]);

  const merged = {};
  for (const category of ["places", "hotels", "restaurants"]) {
    const partners = partner[category].sort((a, b) => (b.rating || 0) - (a.rating || 0) || (a.distanceKm ?? 99) - (b.distanceKm ?? 99));
    // A map entry that is the same place as a partner listing is dropped, so nothing shows twice.
    const known = new Set(partners.map((item) => item.name.toLowerCase()));
    const others = osm[category].filter((item) => !known.has(item.name.toLowerCase()));
    merged[category] = [...partners, ...others].slice(0, limit).map(({ score, ...item }) => item);
  }
  return { ...merged, radiusKm: RADIUS_M / 1000, mapDataAvailable: osm.available };
}
