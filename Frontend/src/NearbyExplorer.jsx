import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "./api/client";
import { PlaceInput } from "./RidePage";

/**
 * "Explore around you" at the top of the visitor dashboard: places to visit, best places to stay and
 * best places to eat around the visitor's current location or any place they search for.
 * Partner listings (with guest ratings) come first; the rest is real map data, never invented.
 */
const HOME = { lat: 22.2456, lng: 76.1508, label: "Omkareshwar" };

const TABS = [
  { key: "places", label: "Places to visit", icon: "temple" },
  { key: "hotels", label: "Best hotels", icon: "bed" },
  { key: "restaurants", label: "Best restaurants", icon: "food" }
];

function TabIcon({ name }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
  if (name === "temple") {
    return (
      <svg {...common}>
        <path d="M12 3c1.5 2 3.5 3 3.5 5H8.5C8.5 6 10.5 5 12 3z" />
        <path d="M6 21V11h12v10M3 21h18M10 21v-5h4v5" />
      </svg>
    );
  }
  if (name === "bed") {
    return (
      <svg {...common}>
        <path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" />
        <circle cx="7" cy="11" r="1.6" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M7 3v8a2 2 0 0 0 2 2v8M7 3v6M11 3v6M16 21V3c-2 1-3 4-3 8h3" />
    </svg>
  );
}

function formatDistance(km) {
  if (km === null || km === undefined) return "";
  return km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m away` : `${km} km away`;
}

export default function NearbyExplorer() {
  const [center, setCenter] = useState(null);
  const [askLocation, setAskLocation] = useState(false);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState("places");
  const [loading, setLoading] = useState(true);
  const [mapLoading, setMapLoading] = useState(false);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");

  // On open: if location is already allowed, use it straight away; if it was blocked, fall back to Omkareshwar;
  // otherwise ask first with our own popup (the browser prompt only appears after the visitor agrees).
  useEffect(() => {
    let cancelled = false;
    const fallback = (message) => {
      if (cancelled) return;
      if (message) setLocationMessage(message);
      setCenter(HOME);
    };
    if (!navigator.geolocation) {
      fallback("Your browser cannot share its location, so we are showing Omkareshwar. Search for any other place above.");
      return;
    }
    if (!navigator.permissions?.query) {
      setAskLocation(true);
      return;
    }
    navigator.permissions
      .query({ name: "geolocation" })
      .then((status) => {
        if (cancelled) return;
        if (status.state === "granted") requestPosition();
        else if (status.state === "denied") fallback("Location is blocked for this site, so we are showing Omkareshwar. Allow it in your browser settings, or search for a place.");
        else setAskLocation(true);
      })
      .catch(() => !cancelled && setAskLocation(true));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!center) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    setMapLoading(false);
    const params = { lat: center.lat, lng: center.lng };
    // Step 1: our own partner places appear straight away. Step 2: the map's places are added when they arrive.
    api
      .get("/places/discover", { params: { ...params, partnerOnly: 1 } })
      .then(({ data: result }) => {
        if (cancelled) return;
        setData(result);
        if (center.label === "Your current location" && result.center?.label) setCenter((current) => ({ ...current, label: result.center.label }));
      })
      .catch(() => !cancelled && setError("Could not load nearby places. Please try again."))
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
        setMapLoading(true);
        api
          .get("/places/discover", { params, timeout: 45000 })
          .then(({ data: full }) => !cancelled && setData(full))
          .catch(() => {})
          .finally(() => !cancelled && setMapLoading(false));
      });
    return () => {
      cancelled = true;
    };
  }, [center?.lat, center?.lng]);

  function requestPosition() {
    setLocationMessage("");
    setAskLocation(false);
    if (!navigator.geolocation) {
      setLocationMessage("Your browser cannot share its location. Search for a place instead.");
      setCenter((current) => current || HOME);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        setCenter({ lat: position.coords.latitude, lng: position.coords.longitude, label: "Your current location" });
      },
      () => {
        setLocating(false);
        setLocationMessage("We could not get your location, so we are showing Omkareshwar. Allow location in your browser, or search for a place.");
        setCenter((current) => current || HOME);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  }
  const useMyLocation = requestPosition;

  const skipLocation = () => {
    setAskLocation(false);
    setCenter((current) => current || HOME);
  };

  const list = data?.[tab] || [];
  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.key, data?.[t.key]?.length ?? 0])), [data]);
  const emptyText = { places: "No places to visit found here.", hotels: "No hotels found here.", restaurants: "No restaurants found here." }[tab];

  return (
    <section className="explorer" aria-label="Around Me">
      {askLocation ? (
        <div className="location-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="loc-modal-title">
          <div className="location-modal">
            <h3 id="loc-modal-title">Allow location access?</h3>
            <p>Chalo Omkareshwar would like to use your current location to show the temples, hotels and restaurants closest to you. Your location is only used to find places and is never shared.</p>
            <div className="explorer-actions">
              <button type="button" className="primary-button" onClick={requestPosition}>
                Allow location
              </button>
              <button type="button" className="ghost-button" onClick={skipLocation}>
                Not now, I will search
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="explorer-head">
        <div>
          <span className="eyebrow">Around Me</span>
          <h1>Places to visit, stay and eat near you</h1>
          <p>
            {center ? (
              <>
                Showing around <b>{center.label}</b>. Search any other place or use your current location.
              </>
            ) : (
              "Finding your location..."
            )}
          </p>
        </div>
        <div className="explorer-search">
          <PlaceInput
            label="Search a place"
            placeholder="e.g. Omkareshwar, Mamleshwar, Indore"
            value={null}
            near={center || HOME}
            onChange={() => {}}
            onSelect={(place) => setCenter({ lat: place.lat, lng: place.lng, label: place.label })}
          />
          <button type="button" className="ghost-button" onClick={useMyLocation} disabled={locating}>
            {locating ? "Finding you..." : "Use my current location"}
          </button>
        </div>
      </div>
      {locationMessage ? <p className="status-line error">{locationMessage}</p> : null}

      <div className="explorer-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`explorer-tab${tab === t.key ? " active" : ""}`} onClick={() => setTab(t.key)}>
            <TabIcon name={t.icon} />
            <span>{t.label}</span>
            <b>{counts[t.key]}</b>
          </button>
        ))}
      </div>

      {error ? <p className="status-line error">{error}</p> : null}
      {loading && center ? <p className="helper-text">Finding the best around {center.label}...</p> : null}

      {center && !loading && !error ? (
        <>
          {mapLoading ? <p className="helper-text">Adding more places from the map...</p> : null}
          {!mapLoading && data && data.mapDataAvailable === false ? (
            <p className="helper-text">More places from the map could not be loaded right now, so only our partner listings are shown. Try again in a moment.</p>
          ) : null}
          <div className="explorer-grid">
            {list.map((item) => (
              <article className="explorer-card" key={item.id}>
                {item.image ? <img className="explorer-photo" src={item.image} alt={item.name} loading="lazy" onError={(event) => (event.currentTarget.style.display = "none")} /> : null}
                <div className="explorer-body">
                  <div className="explorer-top">
                    <span className="explorer-kind">{item.kind}</span>
                    {item.partner ? <span className="explorer-partner">Partner</span> : null}
                    {item.rating ? <span className="explorer-rating">&#9733; {Number(item.rating).toFixed(1)}</span> : null}
                    {item.stars ? <span className="explorer-rating">{item.stars}-star</span> : null}
                  </div>
                  <h3>{item.name}</h3>
                  <p className="explorer-meta">
                    {item.distanceKm !== null ? formatDistance(item.distanceKm) : item.distanceNote || "In Omkareshwar"}
                    {item.address ? ` · ${item.address}` : ""}
                  </p>
                  {item.cuisine ? <p className="explorer-meta">Cuisine: {item.cuisine}</p> : null}
                  {item.openingHours ? <p className="explorer-meta">Open: {item.openingHours}</p> : null}
                  {item.priceNote ? <p className="explorer-meta">{item.priceNote}</p> : null}
                  <div className="explorer-actions">
                    <a className="ghost-button" href={item.directionsUrl} target="_blank" rel="noreferrer">
                      Directions
                    </a>
                    {item.lat !== null && item.lng !== null ? (
                      <Link className="primary-button" to="/ride" state={{ destination: { label: item.address ? `${item.name}, ${item.address}` : item.name, lat: item.lat, lng: item.lng } }}>
                        Ride here
                      </Link>
                    ) : null}
                    {item.detailPath ? (
                      <Link className="ghost-button" to={item.detailPath}>
                        Details
                      </Link>
                    ) : null}
                    {item.phone ? (
                      <a className="ghost-button" href={`tel:${item.phone}`}>
                        Call
                      </a>
                    ) : null}
                  </div>
                </div>
              </article>
            ))}
          </div>
          {!list.length && !mapLoading ? <div className="empty-state">{emptyText} Try another place or a bigger town nearby.</div> : null}
          <p className="helper-text">Ordered by guest rating for partner places, then by how complete the map listing is and how close it is. The map has no guest ratings.</p>
        </>
      ) : null}
    </section>
  );
}
