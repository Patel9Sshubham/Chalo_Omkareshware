import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import api from "./api/client";

/**
 * The ride screen: choose places (with suggestions), confirm the pickup on a satellite map,
 * watch real nearby captains while one is found, see the captain come to you (with a 4-digit PIN),
 * follow the trip live, pay, and rate the captain.
 *
 * Nothing on the map is invented: captains shown are real online drivers reported by their phones,
 * and the route/distance come from road data.
 */

const HOME = { lat: 22.2456, lng: 76.1508 }; // Omkareshwar
const VEHICLES = {
  bike: { name: "Bike", icon: "\u{1F3CD}️", speedKmh: 25 },
  auto: { name: "Auto", icon: "\u{1F6FA}", speedKmh: 20 },
  cab: { name: "Cab", icon: "\u{1F695}", speedKmh: 25 },
  traveller: { name: "Traveller", icon: "\u{1F690}", speedKmh: 22 }
};
const ACTIVE = ["pending", "driver_assigned", "driver_reached", "ride_started"];

// ---------------------------------------------------------------- helpers
function haversineM(a, b) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

function formatDistance(meters) {
  if (meters == null || !Number.isFinite(meters)) return "";
  if (meters < 1000) return `${Math.max(50, Math.round(meters / 50) * 50)} m`;
  return `${(meters / 1000).toFixed(meters < 10000 ? 1 : 0)} km`;
}

const etaMinutes = (meters, kmh) => Math.max(1, Math.round(meters / 1000 / (kmh || 22) * 60));
const hasPoint = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);

function useGeolocation() {
  const [me, setMe] = useState(null);
  const [state, setState] = useState("idle"); // idle | asking | granted | denied | unavailable | unsupported
  const [reason, setReason] = useState("");
  const watchRef = useRef(null);
  const meRef = useRef(null);

  const accept = useCallback((position) => {
    const point = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy };
    meRef.current = point;
    setMe(point);
    setState("granted");
    return point;
  }, []);

  const getOnce = (options) =>
    new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, options));

  // Asks for one position (precise first, then a coarse network fix, which is what laptops give),
  // then keeps watching. Resolves with the point, or null when it could not be found.
  const start = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState("unsupported");
      return null;
    }
    setState("asking");
    let point = null;
    try {
      point = accept(await getOnce({ enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }));
    } catch (first) {
      if (first?.code === 1) {
        setState("denied");
        return null;
      }
      try {
        point = accept(await getOnce({ enableHighAccuracy: false, timeout: 20000, maximumAge: 300000 }));
      } catch (second) {
        setState(second?.code === 1 ? "denied" : "unavailable");
        setReason(second?.code === 3 ? "The device took too long to answer (timeout)." : second?.code === 2 ? "The device could not work out a position (Windows/phone location service is off or has no signal)." : second?.message || "");
        return null;
      }
    }
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = navigator.geolocation.watchPosition(
      (position) => accept(position),
      () => { /* keep the last good position */ },
      { enableHighAccuracy: false, maximumAge: 15000, timeout: 30000 }
    );
    return point;
  }, [accept]);

  useEffect(() => {
    start();
    return () => {
      if (watchRef.current != null) navigator.geolocation?.clearWatch(watchRef.current);
    };
  }, [start]);

  return { me, state, reason, start };
}

// ---------------------------------------------------------------- map
const TILE_SAT = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const TILE_LABELS = "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
const TILE_STREET = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

const dot = (cls, html = "") => L.divIcon({ className: "", html: `<div class="${cls}">${html}</div>`, iconSize: [28, 28], iconAnchor: [14, 14] });
const pin = (cls, label) => L.divIcon({ className: "", html: `<div class="rm-pin ${cls}"><span>${label}</span></div>`, iconSize: [34, 44], iconAnchor: [17, 44] });
const vehicleIcon = (type, big = false) =>
  L.divIcon({ className: "", html: `<div class="rm-vehicle${big ? " big" : ""}">${(VEHICLES[type] || VEHICLES.cab).icon}</div>`, iconSize: big ? [44, 44] : [34, 34], iconAnchor: big ? [22, 22] : [17, 17] });

/** Slides a marker to its new position over `ms` so captains glide instead of jumping. */
function glide(marker, to, ms = 4500) {
  const from = marker.getLatLng();
  if (marker.__raf) cancelAnimationFrame(marker.__raf);
  if (Math.abs(from.lat - to.lat) + Math.abs(from.lng - to.lng) < 1e-7) return;
  const t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    marker.setLatLng([from.lat + (to.lat - from.lat) * k, from.lng + (to.lng - from.lng) * k]);
    if (k < 1) marker.__raf = requestAnimationFrame(step);
  };
  marker.__raf = requestAnimationFrame(step);
}

function RideMap({ me, pickup, destination, route, drivers = [], vehicleType, assigned, pulse, centerPin, onCenterChange, fitKey, mapType, onMapType }) {
  const box = useRef(null);
  const map = useRef(null);
  const layers = useRef({});
  const driverMarkers = useRef(new Map());
  const programmatic = useRef(false);
  const quiet = () => {
    programmatic.current = true;
    setTimeout(() => (programmatic.current = false), 700);
  };
  const onCenter = useRef(onCenterChange);
  onCenter.current = onCenterChange;

  // create once
  useEffect(() => {
    const m = L.map(box.current, { zoomControl: false, attributionControl: true }).setView([HOME.lat, HOME.lng], 15);
    L.control.zoom({ position: "bottomright" }).addTo(m);
    map.current = m;
    layers.current.group = L.layerGroup().addTo(m);
    m.on("moveend", () => {
      if (programmatic.current) {
        programmatic.current = false;
        return;
      }
      const c = m.getCenter();
      onCenter.current?.({ lat: c.lat, lng: c.lng });
    });
    setTimeout(() => m.invalidateSize(), 200);
    return () => {
      driverMarkers.current.forEach((marker) => marker.__raf && cancelAnimationFrame(marker.__raf));
      driverMarkers.current.clear();
      m.remove();
      map.current = null;
      layers.current = {};
    };
  }, []);

  // base map
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    ["base", "labels"].forEach((k) => layers.current[k] && m.removeLayer(layers.current[k]));
    if (mapType === "street") {
      layers.current.base = L.tileLayer(TILE_STREET, { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(m);
    } else {
      layers.current.base = L.tileLayer(TILE_SAT, { maxZoom: 19, attribution: "Tiles &copy; Esri" }).addTo(m);
      layers.current.labels = L.tileLayer(TILE_LABELS, { maxZoom: 19 }).addTo(m);
    }
    layers.current.base.bringToBack();
  }, [mapType]);

  // single-marker layers
  const upsert = (key, latlng, icon, extra) => {
    const l = layers.current;
    if (!hasPoint(latlng)) {
      if (l[key]) {
        l.group.removeLayer(l[key]);
        l[key] = null;
      }
      return;
    }
    if (!l[key]) l[key] = L.marker([latlng.lat, latlng.lng], { icon, ...extra, interactive: false }).addTo(l.group);
    else glide(l[key], latlng, 1500);
  };

  useEffect(() => {
    if (!map.current) return;
    const l = layers.current;
    if (!l.meMarker && hasPoint(me)) {
      l.meMarker = L.marker([me.lat, me.lng], { icon: dot("rm-me", '<i class="rm-me-pulse"></i>'), interactive: false, zIndexOffset: 800 }).addTo(l.group);
    } else if (l.meMarker && hasPoint(me)) {
      glide(l.meMarker, me, 1500);
    }
    if (me?.accuracy && hasPoint(me) && me.accuracy < 300) {
      if (!l.meCircle) l.meCircle = L.circle([me.lat, me.lng], { radius: me.accuracy, weight: 0, fillColor: "#2563eb", fillOpacity: 0.12, interactive: false }).addTo(l.group);
      else l.meCircle.setLatLng([me.lat, me.lng]).setRadius(me.accuracy);
    }
  }, [me]);

  useEffect(() => {
    if (!map.current) return;
    upsert("pickupMarker", centerPin ? null : pickup, pin("start", "A"));
    upsert("destMarker", destination, pin("end", "B"));
  }, [pickup, destination, centerPin]);

  // route line
  useEffect(() => {
    const l = layers.current;
    if (!map.current) return;
    if (l.route) {
      l.group.removeLayer(l.route);
      l.route = null;
    }
    if (route?.length >= 2) l.route = L.polyline(route, { color: "#f97316", weight: 5, opacity: 0.95 }).addTo(l.group);
  }, [route]);

  // pulse ring while searching
  useEffect(() => {
    const l = layers.current;
    if (!map.current) return;
    if (l.pulse) {
      l.group.removeLayer(l.pulse);
      l.pulse = null;
    }
    if (pulse && hasPoint(pickup)) {
      l.pulse = L.marker([pickup.lat, pickup.lng], {
        icon: L.divIcon({ className: "", html: '<div class="rm-radar"><i></i><i></i><i></i></div>', iconSize: [260, 260], iconAnchor: [130, 130] }),
        interactive: false,
        zIndexOffset: -100
      }).addTo(l.group);
    }
  }, [pulse, pickup]);

  // real captains nearby
  useEffect(() => {
    const l = layers.current;
    if (!map.current) return;
    const seen = new Set();
    for (const d of drivers) {
      seen.add(d.key);
      const existing = driverMarkers.current.get(d.key);
      if (existing) glide(existing, d, 4500);
      else {
        const marker = L.marker([d.lat, d.lng], { icon: vehicleIcon(d.vehicleType || vehicleType), interactive: false }).addTo(l.group);
        driverMarkers.current.set(d.key, marker);
      }
    }
    for (const [key, marker] of driverMarkers.current) {
      if (!seen.has(key)) {
        l.group.removeLayer(marker);
        driverMarkers.current.delete(key);
      }
    }
  }, [drivers, vehicleType]);

  // the assigned captain
  useEffect(() => {
    const l = layers.current;
    if (!map.current) return;
    if (!hasPoint(assigned?.position)) {
      if (l.assigned) {
        l.group.removeLayer(l.assigned);
        l.assigned = null;
      }
      return;
    }
    if (!l.assigned) l.assigned = L.marker([assigned.position.lat, assigned.position.lng], { icon: vehicleIcon(assigned.type, true), interactive: false, zIndexOffset: 900 }).addTo(l.group);
    else glide(l.assigned, assigned.position, 4500);
  }, [assigned?.position?.lat, assigned?.position?.lng, assigned?.type]);

  // frame the trip
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (centerPin) return; // while choosing the pickup, the rider drags the map and the pin stays in the middle
    // The rider's own position only widens the view when they are close to the trip (not 200 km away).
    const nearMe = hasPoint(me) && (!hasPoint(pickup) || haversineM(me, pickup) < 25000) ? me : null;
    // While a captain is being found, the nearest few real captains are part of the view too.
    const captains = pulse ? drivers.slice(0, 3) : [];
    const points = [pickup, destination, assigned?.position, nearMe, ...captains].filter(hasPoint).map((p) => [p.lat, p.lng]);
    if (points.length >= 2) {
      quiet();
      m.fitBounds(points, { padding: [60, 60], maxZoom: 17 });
    } else if (points.length === 1) {
      quiet();
      m.setView(points[0], 16);
    }
  }, [fitKey]);

  // move the map to a position (used when the rider's GPS first arrives / pin is reset)
  useEffect(() => {
    if (centerPin && map.current && hasPoint(pickup)) {
      const c = map.current.getCenter();
      if (Math.abs(c.lat - pickup.lat) > 1e-5 || Math.abs(c.lng - pickup.lng) > 1e-5) {
        quiet();
        map.current.setView([pickup.lat, pickup.lng], Math.max(map.current.getZoom(), 17));
      }
    }
  }, [centerPin, pickup?.recenter]);

  return (
    <div className="ride-map-wrap">
      <div ref={box} className="ride-map" />
      {centerPin ? <div className="ride-center-pin" aria-hidden="true"><span>Pickup</span></div> : null}
      <div className="ride-map-toggle">
        <button type="button" className={mapType !== "street" ? "on" : ""} onClick={() => onMapType("satellite")}>Satellite</button>
        <button type="button" className={mapType === "street" ? "on" : ""} onClick={() => onMapType("street")}>Map</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- place search
export function PlaceInput({ label, placeholder, value, onChange, onSelect, near, current }) {
  const [text, setText] = useState(value?.label || "");
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const seq = useRef(0);

  const editing = useRef(false); // true while the rider is typing, so late auto-fills never overwrite them

  useEffect(() => {
    if (value?.label && !editing.current) setText(value.label);
  }, [value?.label]);

  const search = (q) => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) {
      setItems([]);
      return;
    }
    timer.current = setTimeout(async () => {
      const id = ++seq.current;
      setBusy(true);
      try {
        const params = { q };
        if (near) {
          params.lat = near.lat;
          params.lng = near.lng;
        }
        const { data } = await api.get("/places/suggest", { params });
        if (id === seq.current) setItems(data.places || []);
      } catch {
        if (id === seq.current) setItems([]);
      } finally {
        if (id === seq.current) setBusy(false);
      }
    }, 260);
  };

  return (
    <div className="place-input">
      <label className="field">
        <span>{label}</span>
        <input
          value={text}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          onChange={(e) => {
            editing.current = true;
            setText(e.target.value);
            onChange?.(null); // typing again clears the earlier choice until a suggestion is picked
            setOpen(true);
            search(e.target.value);
          }}
        />
      </label>
      {open && (items.length || current || busy) ? (
        <ul className="place-list" role="listbox">
          {current ? (
            <li>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { editing.current = false; current(); setOpen(false); }}>
                <b>&#9678; Use my current location</b>
                <small>Pick up from where you are</small>
              </button>
            </li>
          ) : null}
          {items.map((place) => (
            <li key={`${place.label}-${place.lat}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  editing.current = false;
                  onSelect({ label: place.label, lat: place.lat, lng: place.lng });
                  setText(place.label);
                  setOpen(false);
                }}
              >
                <b>{place.name}</b>
                <small>{place.label}</small>
              </button>
            </li>
          ))}
          {busy && !items.length ? <li className="place-hint">Searching...</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- the page
export default function RidePage({ qr, QrPaymentPanel }) {
  const geo = useGeolocation();
  const { me } = geo;
  const [mapType, setMapType] = useState("satellite");
  const [booking, setBooking] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [step, setStep] = useState("plan"); // plan | confirm
  const [pickup, setPickup] = useState(null);
  const routed = useLocation().state?.destination;
  // "Ride here" on the dashboard's nearby places opens this screen with the drop already chosen.
  const [destination, setDestination] = useState(() => (routed && Number.isFinite(routed.lat) && Number.isFinite(routed.lng) ? { label: routed.label, lat: routed.lat, lng: routed.lng } : null));
  const [vehicle, setVehicle] = useState("auto");
  const [options, setOptions] = useState(null);
  const [estimateTick, setEstimateTick] = useState(0);
  const [route, setRoute] = useState(null);
  const [nearby, setNearby] = useState([]);
  const [otherTypes, setOtherTypes] = useState({});
  const [nearestByType, setNearestByType] = useState({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [thanks, setThanks] = useState("");
  // Opened from "Ride here": the drop is fixed to that place (it can still be changed on purpose).
  const [dropLocked, setDropLocked] = useState(() => Boolean(routed && Number.isFinite(routed.lat) && Number.isFinite(routed.lng)));
  // An old ride that was never rated. It is an optional card, never a screen that blocks booking a new ride.
  const [pendingRating, setPendingRating] = useState(null);
  const firstFix = useRef(false);
  const pickupTouched = useRef(false);

  // --- resume an unfinished ride
  const loadActive = useCallback(async () => {
    try {
      const { data } = await api.get("/bookings/mine");
      const list = data.bookings || [];
      const live = list.find((b) => ACTIVE.includes(b.status));
      // A finished ride whose payment is still open must be settled, so it keeps the payment screen.
      const unpaid = list.find((b) => b.status === "ride_completed" && b.paymentStatus !== "paid" && Date.now() - new Date(b.updatedAt).getTime() < 24 * 3600 * 1000);
      setBooking(live || unpaid || null);
      let dismissed = [];
      try {
        dismissed = JSON.parse(localStorage.getItem("co_rating_dismissed") || "[]");
      } catch {
        /* storage can be unavailable */
      }
      const unrated = list.find(
        (b) => ["ride_completed", "payment_settled"].includes(b.status) && b.paymentStatus === "paid" && !b.rating?.ratedAt && b.driver && !dismissed.includes(b.bookingId) && Date.now() - new Date(b.updatedAt).getTime() < 7 * 24 * 3600 * 1000
      );
      setPendingRating(live || unpaid ? null : unrated || null);
    } catch {
      /* keep the last known state */
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadActive();
  }, [loadActive]);

  // --- keep the active ride fresh
  useEffect(() => {
    if (!booking) return undefined;
    const id = setInterval(async () => {
      try {
        const { data } = await api.get(`/bookings/${booking.bookingId}`);
        setBooking(data.booking);
      } catch {
        /* ignore a missed poll */
      }
    }, 4000);
    return () => clearInterval(id);
  }, [booking?.bookingId]);

  // --- rider position goes to the captain while the ride is on
  useEffect(() => {
    if (!booking || !ACTIVE.includes(booking.status) || !hasPoint(me)) return undefined;
    const send = () => api.patch(`/bookings/${booking.bookingId}/location`, { lat: me.lat, lng: me.lng, accuracy: me.accuracy }).catch(() => {});
    send();
    const id = setInterval(send, 12000);
    return () => clearInterval(id);
  }, [booking?.bookingId, booking?.status, me?.lat, me?.lng]);

  // --- first GPS fix becomes the pickup (the rider can still change it)
  useEffect(() => {
    if (!hasPoint(me) || firstFix.current || booking) return;
    firstFix.current = true;
    api
      .get("/places/reverse", { params: { lat: me.lat, lng: me.lng } })
      .then(({ data }) => {
        if (!pickupTouched.current) setPickup((current) => current || { label: data.label || "My current location", lat: me.lat, lng: me.lng, recenter: Date.now() });
      })
      .catch(() => {
        if (!pickupTouched.current) setPickup((current) => current || { label: "My current location", lat: me.lat, lng: me.lng, recenter: Date.now() });
      });
  }, [me, booking]);

  // --- route preview + fares for every vehicle, whenever both points are known
  useEffect(() => {
    if (!hasPoint(pickup) || !hasPoint(destination)) {
      setRoute(null);
      setOptions(null);
      return undefined;
    }
    let cancelled = false;
    const id = setTimeout(async () => {
      try {
        const { data } = await api.post("/bookings/estimate", {
          pickup: pickup.label,
          destination: destination.label,
          all: true,
          pickupCoords: { lat: pickup.lat, lng: pickup.lng },
          destinationCoords: { lat: destination.lat, lng: destination.lng }
        });
        if (cancelled) return;
        setOptions(data.options);
        setRoute(data.route?.geometry || null);
      } catch {
        if (!cancelled) setOptions(null);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [pickup?.lat, pickup?.lng, destination?.lat, destination?.lng, estimateTick]);

  // --- real captains around the pickup while planning / searching
  const nearPoint = booking?.pickupCoords?.lat != null ? booking.pickupCoords : pickup;
  const nearType = booking ? booking.vehicleType : vehicle;
  const watchNearby = !booking ? step === "confirm" : booking.status === "pending";
  useEffect(() => {
    if (!watchNearby || !hasPoint(nearPoint)) {
      setNearby([]);
      return undefined;
    }
    let live = true;
    const pull = async () => {
      try {
        const { data } = await api.get("/bookings/nearby-drivers", { params: { lat: nearPoint.lat, lng: nearPoint.lng, vehicleType: nearType, radiusKm: 10 } });
        if (live) {
          setNearby(data.drivers || []);
          setOtherTypes(data.otherTypes || {});
          setNearestByType(data.nearestByType || {});
        }
      } catch {
        /* ignore */
      }
    };
    pull();
    const id = setInterval(pull, 5000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [watchNearby, nearPoint?.lat, nearPoint?.lng, nearType]);

  // --- stage
  const stage = useMemo(() => {
    if (!booking) return step === "confirm" ? "confirm" : "plan";
    if (booking.status === "pending") return "searching";
    if (["driver_assigned", "driver_reached"].includes(booking.status)) return "assigned";
    if (booking.status === "ride_started") return "riding";
    if (["ride_completed", "payment_settled"].includes(booking.status)) {
      if (booking.paymentStatus !== "paid") return "payment";
      if (!booking.rating?.ratedAt) return "rating";
    }
    return "plan";
  }, [booking, step]);

  useEffect(() => {
    setFitKey((k) => k + 1);
  }, [stage, booking?.bookingId, destination?.lat, stage === "searching" ? Math.min(nearby.length, 3) : 0]);

  const bookingPickup = booking?.pickupCoords?.lat != null ? { lat: booking.pickupCoords.lat, lng: booking.pickupCoords.lng } : null;
  const bookingDest = booking?.destinationCoords?.lat != null ? { lat: booking.destinationCoords.lat, lng: booking.destinationCoords.lng } : null;
  const driverPos = hasPoint(booking?.driverLocation) ? { lat: booking.driverLocation.lat, lng: booking.driverLocation.lng } : null;
  const live = Boolean(booking);

  const mapPickup = live ? bookingPickup : pickup;
  const mapDest = live ? bookingDest : destination;
  const mapRoute = live ? booking?.routeGeometry : route;

  // --- actions
  const book = async () => {
    try {
      setBusy(true);
      setMessage("");
      const { data } = await api.post("/bookings", {
        pickup: pickup.label,
        destination: destination.label,
        vehicleType: vehicle,
        paymentMethod: "cash",
        pickupCoords: { lat: pickup.lat, lng: pickup.lng },
        destinationCoords: { lat: destination.lat, lng: destination.lng },
        // The fare shown on screen is the fare charged: the quote locks it, and a changed fare is refused, not applied.
        quote: options?.[vehicle]?.quote,
        expectedAmount: options?.[vehicle]?.totalAmount,
        pickupLocation: hasPoint(me) ? { lat: me.lat, lng: me.lng, accuracy: me.accuracy } : undefined,
        shareLocation: hasPoint(me)
      });
      setBooking(data.booking);
      setThanks("");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not book the ride. Please try again.");
      if (error.response?.data?.fareChanged) setEstimateTick((tick) => tick + 1); // show the new fare so the rider can confirm it
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    try {
      setBusy(true);
      await api.patch(`/bookings/${booking._id}/cancel`);
      setBooking(null);
      setConfirmCancel(false);
      setStep("plan");
      setMessage("Ride cancelled.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not cancel this ride.");
    } finally {
      setBusy(false);
    }
  };

  const choosePayment = async (method) => {
    try {
      setMessage("");
      const { data } = await api.patch(`/bookings/${booking.bookingId}/payment-method`, { paymentMethod: method });
      setBooking((current) => ({ ...current, ...data.booking }));
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not change the payment method.");
    }
  };

  const ratePending = async (value) => {
    if (!pendingRating || !value) return;
    try {
      await api.post(`/bookings/${pendingRating.bookingId}/rating`, { stars: value });
      setThanks("Thanks for rating your last ride!");
      setPendingRating(null);
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not save your rating.");
    }
  };

  const dismissPending = () => {
    try {
      const list = JSON.parse(localStorage.getItem("co_rating_dismissed") || "[]");
      localStorage.setItem("co_rating_dismissed", JSON.stringify([...list, pendingRating.bookingId].slice(-50)));
    } catch {
      /* storage can be unavailable */
    }
    setPendingRating(null);
  };

  const usePickupHere = async () => {
    pickupTouched.current = true;
    let point = hasPoint(me) ? me : null;
    if (!point) {
      setMessage("Finding your location...");
      point = await geo.start();
      if (!hasPoint(point)) {
        setMessage(
          geo.state === "denied"
            ? "Location is blocked for this site. Click the location/lock icon in the address bar, choose Allow, then tap the button again."
            : `Could not get your location. ${geo.reason || ""} Turn on device location (Windows: Settings > Privacy > Location), then tap the button again.`
        );
        return;
      }
    }
    setMessage("");
    let label = "My current location";
    try {
      const { data } = await api.get("/places/reverse", { params: { lat: point.lat, lng: point.lng } });
      label = data.label || label;
    } catch {
      /* keep the default label */
    }
    setPickup({ label, lat: point.lat, lng: point.lng, recenter: Date.now() });
  };

  const submitRating = async (skip = false) => {
    try {
      if (!skip) {
        setBusy(true);
        await api.post(`/bookings/${booking.bookingId}/rating`, { stars, comment });
      }
      setThanks(skip ? "Ride complete. Thank you for travelling with us!" : "Thanks for your feedback! Ride complete.");
      setBooking(null);
      setStep("plan");
      setDestination(null);
      setStars(0);
      setComment("");
    } catch (error) {
      setMessage(error.response?.data?.message || "Could not save your rating.");
    } finally {
      setBusy(false);
    }
  };

  const toDriverM = driverPos && bookingPickup ? haversineM(driverPos, bookingPickup) : null;
  const toDestM = driverPos && bookingDest ? haversineM(driverPos, bookingDest) : null;
  const speed = VEHICLES[booking?.vehicleType || vehicle]?.speedKmh;
  const trip = (
    <div className="trip-card">
      <div className="trip-row"><i className="dotA" /><div><small>Pickup</small><b>{(live ? booking.pickup : pickup?.label) || "-"}</b></div></div>
      <div className="trip-row"><i className="dotB" /><div><small>Drop</small><b>{(live ? booking.destination : destination?.label) || "-"}</b></div></div>
      {live ? (
        <div className="trip-fare">
          <span>{VEHICLES[booking.vehicleType]?.icon} {VEHICLES[booking.vehicleType]?.name} &middot; {booking.distanceKm} km</span>
          <b>Rs {booking.totalAmount}</b>
        </div>
      ) : null}
    </div>
  );

  return (
    <main className="page ride-page">
      <RideMap
        me={me}
        pickup={mapPickup}
        destination={mapDest}
        route={mapRoute}
        drivers={watchNearby ? nearby : []}
        vehicleType={nearType}
        assigned={live && driverPos && ["driver_assigned", "driver_reached", "ride_started"].includes(booking.status) ? { position: driverPos, type: booking.vehicleType } : null}
        pulse={stage === "searching"}
        centerPin={stage === "confirm"}
        onCenterChange={async (point) => {
          setPickup((current) => ({ label: "Locating...", ...point, recenter: current?.recenter }));
          try {
            const { data } = await api.get("/places/reverse", { params: point });
            setPickup((current) => (current && current.lat === point.lat ? { ...current, label: data.label || "Pinned location" } : current));
          } catch {
            setPickup((current) => (current && current.lat === point.lat ? { ...current, label: "Pinned location" } : current));
          }
        }}
        fitKey={fitKey}
        mapType={mapType}
        onMapType={setMapType}
      />

      <section className="ride-sheet">
        {["denied", "unavailable", "unsupported"].includes(geo.state) ? (
          <div className="loc-banner">
            <div>
              <b>Turn on location</b>
              <p>
                {geo.state === "denied"
                  ? "Location is blocked in your browser. Click the location icon in the address bar, choose Allow, then press the button."
                  : geo.state === "unavailable"
                  ? `Your browser is allowed to use location, but the device did not give one. ${geo.reason}`
                  : "We use your location to find your pickup point, show nearby captains and let your captain find you."}
              </p>
            </div>
            <button type="button" className="primary-button" onClick={() => geo.start()}>Turn on location</button>
          </div>
        ) : null}
        {message ? <p className="status-line error">{message}</p> : null}
        {thanks ? <p className="status-line">{thanks}</p> : null}

        {!loaded ? <p className="helper-text">Loading...</p> : null}

        {loaded && stage === "plan" ? (
          <div className="ride-panel">
            <h2>Where to?</h2>
            {pendingRating ? (
              <div className="rate-last">
                <div>
                  <b>How was your last ride with {pendingRating.driver?.name || pendingRating.driverName || "your captain"}?</b>
                  <small>{pendingRating.pickup} &rarr; {pendingRating.destination}</small>
                </div>
                <div className="stars small" role="radiogroup" aria-label="Rate your last ride">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button type="button" key={n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => ratePending(n)}>
                      &#9733;
                    </button>
                  ))}
                </div>
                <button type="button" className="link-button" onClick={dismissPending}>
                  Not now
                </button>
              </div>
            ) : null}
            <PlaceInput
              label="Pickup"
              placeholder="Search pickup (e.g. omk, bus stand)"
              value={pickup}
              near={me || pickup}
              onChange={() => {
                pickupTouched.current = true;
                setPickup(null);
              }}
              onSelect={(place) => {
                pickupTouched.current = true;
                setPickup({ ...place, recenter: Date.now() });
              }}
              current={hasPoint(me) ? async () => {
                let label = "My current location";
                try {
                  const { data } = await api.get("/places/reverse", { params: { lat: me.lat, lng: me.lng } });
                  label = data.label || label;
                } catch { /* keep the default label */ }
                setPickup({ label, lat: me.lat, lng: me.lng, recenter: Date.now() });
              } : null}
            />
            <button type="button" className="ghost-button full-width use-here" onClick={usePickupHere}>
              Use my current location as pickup
            </button>
            {dropLocked && destination ? (
              <div className="drop-fixed">
                <div>
                  <small>Drop (fixed)</small>
                  <b>{destination.label}</b>
                </div>
                <button type="button" className="link-button" onClick={() => setDropLocked(false)}>
                  Change
                </button>
              </div>
            ) : (
              <PlaceInput
                label="Drop"
                placeholder="Search destination (e.g. ind, Mamleshwar)"
                value={destination}
                near={me || pickup}
                onChange={() => setDestination(null)}
                onSelect={(place) => setDestination(place)}
              />
            )}
            <button type="button" className="primary-button full-width" disabled={!hasPoint(pickup) || !hasPoint(destination)} onClick={() => setStep("confirm")}>
              Next: confirm pickup
            </button>
            <p className="helper-text">Pickup is your current location by default. Search to pick up from somewhere else. Choose places from the suggestions so we can show your route and fare.</p>
          </div>
        ) : null}

        {stage === "confirm" ? (
          <div className="ride-panel">
            <h2>Confirm your pickup</h2>
            <p className="helper-text">Drag the map so the pin sits exactly where your captain should find you.</p>
            <div className="pickup-chip"><i className="dotA" /> <b>{pickup?.label || "Locating..."}</b></div>
            <div className="vehicle-list">
              {Object.entries(VEHICLES).map(([key, v]) => {
                const opt = options?.[key];
                return (
                  <button type="button" key={key} className={`vehicle-option${vehicle === key ? " on" : ""}`} onClick={() => setVehicle(key)}>
                    <span className="vi">{v.icon}</span>
                    <span className="vt">
                      <b>{v.name}</b>
                      <small>
                        {opt
                          ? opt.driversNearby
                            ? `${opt.driversNearby} captain${opt.driversNearby > 1 ? "s" : ""} nearby, ${formatDistance(opt.nearestKm * 1000)} away`
                            : "No captains nearby right now"
                          : "..."}
                      </small>
                    </span>
                    <b className="vp">{opt ? `Rs ${opt.totalAmount}` : ""}</b>
                  </button>
                );
              })}
            </div>
            {options?.[vehicle] ? <p className="helper-text">Trip: {options[vehicle].distanceKm} km &middot; about {options[vehicle].timeMinutes} min by road</p> : null}
            <div className="ride-actions">
              <button type="button" className="ghost-button" onClick={() => setStep("plan")}>Back</button>
              <button type="button" className="primary-button" disabled={busy || !options?.[vehicle] || !hasPoint(pickup)} onClick={book}>
                {busy ? "Booking..." : `Confirm pickup & book ${VEHICLES[vehicle].name}`}
              </button>
            </div>
          </div>
        ) : null}

        {stage === "searching" ? (
          <div className="ride-panel">
            <h2 className="searching">Finding captain for you<span className="dots" /></h2>
            {nearby.length ? (
              <>
                <p className="helper-text">
                  {nearby.length} {VEHICLES[booking.vehicleType].name.toLowerCase()} captain{nearby.length > 1 ? "s are" : " is"} online near you. We are asking the nearest one first.
                </p>
                <ul className="captain-list">
                  {nearby.slice(0, 5).map((c, i) => (
                    <li key={c.key}>
                      <span>{VEHICLES[c.vehicleType]?.icon} Captain {i + 1}</span>
                      <b>{formatDistance(c.distanceKm * 1000)} away</b>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="helper-text">
                No {VEHICLES[booking.vehicleType].name.toLowerCase()} captain is online within 10 km of your pickup right now.
                {Object.keys(nearestByType).length
                  ? " Captains online right now: " +
                    Object.entries(nearestByType)
                      .map(([t, km]) => `${VEHICLES[t]?.name || t} (${formatDistance(km * 1000)} from your pickup)`)
                      .join(", ") +
                    ". Cancel and choose that vehicle, or change your pickup closer to them."
                  : " No captain of any vehicle is online at the moment. We keep searching."}
              </p>
            )}
            {trip}
            {confirmCancel ? (
              <div className="confirm-row">
                <span>Cancel this ride? It is free until a captain accepts.</span>
                <button type="button" className="primary-button" onClick={cancel} disabled={busy}>Yes, cancel</button>
                <button type="button" className="ghost-button" onClick={() => setConfirmCancel(false)}>Keep searching</button>
              </div>
            ) : (
              <button type="button" className="ghost-button full-width" onClick={() => setConfirmCancel(true)}>Cancel ride</button>
            )}
          </div>
        ) : null}

        {stage === "assigned" ? (
          <div className="ride-panel">
            <h2>{booking.status === "driver_reached" ? "Your captain has arrived" : "Captain is on the way"}</h2>
            <div className="captain-card">
              <div className="avatar">{(booking.driverName || "C").slice(0, 1)}</div>
              <div>
                <b>{booking.driver?.name || booking.driverName}</b>
                <small>
                  {booking.driver?.rating ? `★ ${Number(booking.driver.rating).toFixed(1)} · ` : ""}
                  {booking.driver?.vehicleNumber || booking.driverVehicleNumber}
                </small>
              </div>
              <a className="ghost-button" href={`tel:${booking.driver?.mobile || booking.driverContact}`}>Call</a>
            </div>
            <div className="distance-chip">
              {booking.status === "driver_reached"
                ? "Captain is at your pickup point"
                : toDriverM != null
                  ? `Captain is ${formatDistance(toDriverM)} away · about ${etaMinutes(toDriverM, speed)} min`
                  : "Captain has not shared a position yet"}
            </div>
            <div className="pin-box">
              <small>Share this PIN with your captain to start the ride</small>
              <div className="pin-digits">{String(booking.startPin || "----").split("").map((d, i) => <span key={i}>{d}</span>)}</div>
            </div>
            {trip}
            {confirmCancel ? (
              <div className="confirm-row">
                <span>A captain is already on the way, so a cancellation fee may apply. Cancel anyway?</span>
                <button type="button" className="primary-button" onClick={cancel} disabled={busy}>Yes, cancel</button>
                <button type="button" className="ghost-button" onClick={() => setConfirmCancel(false)}>Keep ride</button>
              </div>
            ) : (
              <button type="button" className="ghost-button full-width" onClick={() => setConfirmCancel(true)}>Cancel ride</button>
            )}
          </div>
        ) : null}

        {stage === "riding" ? (
          <div className="ride-panel">
            <h2>Trip in progress</h2>
            <div className="distance-chip">
              {toDestM != null ? `${formatDistance(toDestM)} to destination · about ${etaMinutes(toDestM, speed)} min` : "Following your trip live"}
            </div>
            <div className="captain-card">
              <div className="avatar">{(booking.driverName || "C").slice(0, 1)}</div>
              <div>
                <b>{booking.driver?.name || booking.driverName}</b>
                <small>{booking.driver?.vehicleNumber || booking.driverVehicleNumber}</small>
              </div>
              <a className="ghost-button" href={`tel:${booking.driver?.mobile || booking.driverContact}`}>Call</a>
            </div>
            {trip}
          </div>
        ) : null}

        {stage === "payment" ? (
          <div className="ride-panel">
            <h2>You have arrived</h2>
            <div className="fare-big">Rs {booking.totalAmount}</div>
            <p className="helper-text">Trip of {booking.distanceKm} km completed. Choose how you want to pay.</p>
            <div className="pay-choices">
              <button type="button" className={`pay-choice${booking.paymentChoice === "cash" ? " on" : ""}`} onClick={() => choosePayment("cash")}>
                <b>Cash</b>
                <small>Hand Rs {booking.totalAmount} to your captain</small>
              </button>
              {qr ? (
                <button type="button" className={`pay-choice${booking.paymentChoice === "qr" ? " on" : ""}`} onClick={() => choosePayment("qr")}>
                  <b>Scan QR (UPI)</b>
                  <small>Pay with any UPI app</small>
                </button>
              ) : null}
              <div className="pay-choice off">
                <b>Pay online <em className="payment-option-flag soon">Coming soon</em></b>
                <small>Cards, UPI, net banking</small>
              </div>
            </div>
            {booking.paymentChoice === "qr" && qr ? (
              <QrPaymentPanel qr={qr} amount={booking.totalAmount} bookingId={booking.bookingId} reference={booking.paymentReference} paid={false} onReported={loadActive} />
            ) : null}
            <p className="helper-text pay-wait">Waiting for your captain to confirm the payment. This updates automatically.</p>
          </div>
        ) : null}

        {stage === "rating" ? (
          <div className="ride-panel">
            <h2>Payment received. Thank you!</h2>
            <p className="helper-text">How was your ride with {booking.driver?.name || booking.driverName}?</p>
            <div className="stars" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button type="button" key={n} className={n <= stars ? "on" : ""} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setStars(n)}>
                  &#9733;
                </button>
              ))}
            </div>
            <textarea className="rating-note" rows={3} maxLength={500} placeholder="Anything to add? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
            <div className="ride-actions">
              <button type="button" className="ghost-button" onClick={() => submitRating(true)}>Skip</button>
              <button type="button" className="primary-button" disabled={!stars || busy} onClick={() => submitRating(false)}>Submit rating</button>
            </div>
          </div>
        ) : null}

        <p className="helper-text ride-links">
          <Link to="/my-bookings">My bookings</Link> &middot; <Link to="/refund-policy">Cancellation policy</Link>
        </p>
      </section>
    </main>
  );
}
