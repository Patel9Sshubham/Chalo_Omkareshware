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

  return {
    pickupLink,
    destinationLink,
    routeLink,
    pickupPinLink,
    liveLocationLink,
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
