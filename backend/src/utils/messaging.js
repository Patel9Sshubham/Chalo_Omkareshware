function buildGoogleMapsLink(query) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildCoordinatesLink(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return "";
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function buildBookingTracking(booking) {
  const pickupLink = buildGoogleMapsLink(booking.pickup);
  const destinationLink = buildGoogleMapsLink(booking.destination);
  const routeLink = buildGoogleMapsLink(`${booking.pickup} to ${booking.destination}`);
  const pickupPinLink = buildCoordinatesLink(booking.pickupLocation?.lat, booking.pickupLocation?.lng);
  const liveLocationLink = buildCoordinatesLink(booking.liveLocation?.lat, booking.liveLocation?.lng);
  const driverLocationLink = buildCoordinatesLink(booking.driverLocation?.lat, booking.driverLocation?.lng);

  return {
    pickupLink,
    destinationLink,
    routeLink,
    pickupPinLink,
    liveLocationLink,
    driverLocationLink,
    statusLabel: String(booking.status || "").replace(/_/g, " "),
    etaMinutes: booking.estimatedTimeMinutes || 0
  };
}

/**
 * Providers need E.164. Indian numbers are usually stored as "98765 43210" or
 * "+91 98765 43210", so normalise to a single canonical form before sending.
 */
export function normalizePhoneNumber(value = "") {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits;

  const bare = digits.replace(/\D/g, "");
  if (!bare) return "";
  if (bare.length === 10) return `+${process.env.DEFAULT_COUNTRY_CODE || "91"}${bare}`;
  if (bare.length === 12 && bare.startsWith("91")) return `+${bare}`;
  if (bare.length === 11 && bare.startsWith("0")) {
    return `+${process.env.DEFAULT_COUNTRY_CODE || "91"}${bare.slice(1)}`;
  }
  return `+${bare}`;
}

export function getAdminWhatsAppNumber() {
  return normalizePhoneNumber(process.env.ADMIN_WHATSAPP_NUMBER || process.env.ADMIN_PHONE || "");
}

export function getAdminEmail() {
  return String(process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_EMAIL || "").trim();
}

/** Public address of the user website, used for "track your ride" buttons in emails. */
export function getAppUrl() {
  const raw = process.env.PUBLIC_APP_URL || process.env.FRONTEND_URL || "http://localhost:3000";
  return String(raw).trim().replace(/\/+$/, "");
}

function minutesAgoLabel(date) {
  if (!date) return "";
  const seconds = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min ago` : `${Math.round(minutes / 60)} h ago`;
}

/**
 * The driver details a rider needs when their driver is on the way: name,
 * mobile, vehicle and where the driver is right now. Returned as "Label: value"
 * lines so every channel (and the HTML email) can show them neatly.
 */
export function describeDriverForRider(booking, driver = null) {
  const name = driver?.name || booking.driver?.name || booking.driverName || "";
  const mobile = driver?.mobile || booking.driver?.mobile || booking.driverContact || "";
  const vehicleType = driver?.vehicleType || booking.driver?.vehicleType || booking.vehicleType || "";
  const vehicleNumber = driver?.vehicleNumber || booking.driver?.vehicleNumber || booking.driverVehicleNumber || "";
  const locationLink = buildCoordinatesLink(booking.driverLocation?.lat, booking.driverLocation?.lng);

  const lines = [];
  if (name) lines.push(`Driver: ${name}`);
  if (mobile) lines.push(`Driver mobile: ${mobile}`);
  if (vehicleNumber) lines.push(`Vehicle: ${[vehicleType, vehicleNumber].filter(Boolean).join(" - ")}`);
  if (locationLink) {
    const ago = minutesAgoLabel(booking.driverLocation?.updatedAt);
    lines.push(`Driver location: ${locationLink}${ago ? ` (updated ${ago})` : ""}`);
  } else {
    lines.push("Driver location: shown live on your tracking page once the driver shares it");
  }
  return lines.join("\n");
}

export function buildTrackingCta() {
  return { label: "Track your ride live", url: `${getAppUrl()}/my-bookings` };
}
