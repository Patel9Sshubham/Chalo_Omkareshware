import crypto from "node:crypto";
import Booking from "../models/Booking.js";
import Driver from "../models/Driver.js";
import Notification from "../models/Notification.js";
import { haversineKm, resolvePickupCoords } from "./geo.js";
import { notify } from "./notify.js";
import { getCommissionPercent, payoutFor, payoutLine } from "./commission.js";
import { buildBookingTracking, getAdminEmail, getAdminWhatsAppNumber, getAppUrl } from "./messaging.js";

/**
 * Driver dispatch
 *
 * A ride is offered to ONE driver at a time, nearest first:
 *   - only drivers who are online, approved, in the right vehicle class, not already
 *     on a ride, and whose phone reported a position in the last few minutes;
 *   - only drivers within DISPATCH_MAX_KM (default 10 km) of the pickup;
 *   - if the driver rejects, or does not answer within DISPATCH_OFFER_SECONDS
 *     (default 2 minutes), the ride moves to the next nearest driver;
 *   - if nobody is left, the admin is alerted and the ride is retried every cycle until
 *     DISPATCH_EXPIRE_MINUTES (default 15), then cancelled and the rider is told.
 * When the pickup cannot be placed on the map, the nearest-driver rule cannot apply, so
 * the best-rated online driver is asked instead.
 */
const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function dispatchConfig() {
  return {
    maxKm: positive(process.env.DISPATCH_MAX_KM, 10),
    offerSeconds: positive(process.env.DISPATCH_OFFER_SECONDS, 120),
    expireMinutes: positive(process.env.DISPATCH_EXPIRE_MINUTES, 15),
    freshMinutes: positive(process.env.DRIVER_LOCATION_FRESH_MINUTES, 10)
  };
}

const ACTIVE_RIDE = ["driver_assigned", "driver_reached", "ride_started"];

async function busyDriverIds() {
  const rows = await Booking.find({ driver: { $ne: null }, status: { $in: ACTIVE_RIDE } }).select("driver").lean();
  return rows.map((row) => row.driver);
}

/** Eligible drivers for this booking, nearest first. */
export async function findCandidates(booking) {
  const cfg = dispatchConfig();
  const freshSince = new Date(Date.now() - cfg.freshMinutes * 60 * 1000);
  const exclude = [...(booking.rejectedBy || []), ...(await busyDriverIds())];

  const drivers = await Driver.find({
    status: { $in: ["approved", "active"] },
    vehicleType: booking.vehicleType,
    isOnline: true,
    "location.updatedAt": { $gte: freshSince },
    _id: { $nin: exclude }
  }).lean();

  const pickup = booking.pickupCoords?.lat != null ? booking.pickupCoords : null;
  const scored = drivers.map((driver) => ({
    driver,
    distanceKm: pickup && driver.location?.lat != null ? haversineKm(pickup, driver.location) : null
  }));

  if (pickup) {
    return scored.filter((row) => row.distanceKm !== null && row.distanceKm <= cfg.maxKm).sort((a, b) => a.distanceKm - b.distanceKm);
  }
  return scored.sort((a, b) => (b.driver.rating || 0) - (a.driver.rating || 0));
}

/**
 * Real online drivers around a point, for the "finding captain" map. Only position
 * and an opaque key are returned (no names), and only drivers who could take a ride.
 */
export async function nearbyDrivers({ lat, lng, vehicleType, radiusKm = 6 }) {
  const cfg = dispatchConfig();
  const freshSince = new Date(Date.now() - cfg.freshMinutes * 60 * 1000);
  const busy = await busyDriverIds();
  const drivers = await Driver.find({
    status: { $in: ["approved", "active"] },
    isOnline: true,
    ...(vehicleType ? { vehicleType } : {}),
    "location.updatedAt": { $gte: freshSince },
    _id: { $nin: busy }
  })
    .select("location vehicleType")
    .lean();

  const secret = process.env.JWT_SECRET || "chalo";
  return drivers
    .map((driver) => ({
      key: crypto.createHash("sha1").update(`${secret}${driver._id}`).digest("hex").slice(0, 10),
      vehicleType: driver.vehicleType,
      lat: driver.location.lat,
      lng: driver.location.lng,
      updatedAt: driver.location.updatedAt,
      distanceKm: haversineKm({ lat, lng }, driver.location)
    }))
    .filter((driver) => driver.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 25)
    .map(({ distanceKm, ...rest }) => ({ ...rest, distanceKm: Math.round(distanceKm * 100) / 100 }));
}

async function sendOffer(booking, driver, distanceKm) {
  const tracking = buildBookingTracking(booking);
  const percent = await getCommissionPercent();
  const away = distanceKm != null ? ` Pickup is about ${distanceKm.toFixed(1)} km from you.` : "";

  await Notification.create({
    audience: "driver",
    type: "new_booking_request",
    title: "New Ride Request",
    message: `Booking ${booking.bookingId} is waiting for your response.${away}`,
    booking: booking._id,
    user: booking.user,
    driver: driver._id
  });

  await notify({
    audience: "driver",
    event: "booking_assigned",
    bookingId: booking.bookingId,
    phone: driver.mobile,
    email: driver.email,
    subject: `New ride request - ${booking.bookingId}`,
    cta: { label: "Open driver dashboard", url: `${getAppUrl()}/driver/dashboard` },
    smsBody: `New ride ${booking.bookingId}: ${booking.pickup} to ${booking.destination}. Fare Rs ${booking.totalAmount}, you get Rs ${payoutFor(booking, percent).driverEarning}.${away} Reply in your driver dashboard.`,
    body:
      `NEW RIDE REQUEST - please accept or reject in your driver dashboard.\n` +
      `Booking: ${booking.bookingId}\n` +
      `Pickup: ${booking.pickup}\n` +
      `Drop: ${booking.destination}\n` +
      (distanceKm != null ? `Distance to pickup: ${distanceKm.toFixed(1)} km from your location\n` : "") +
      `Fare: Rs ${booking.totalAmount}\n` +
      `Your earning: ${payoutLine(booking, percent)}\n` +
      `Customer: ${booking.customerName || "Guest"} (${booking.customerPhone || "number not shared"})\n` +
      (tracking.pickupPinLink ? `Customer location: ${tracking.pickupPinLink}\n` : "") +
      `Route map: ${tracking.routeLink}\n` +
      `This request moves to the next driver if you do not answer in ${Math.round(dispatchConfig().offerSeconds / 60) || 1} minute(s).`
  });
}

async function alertNoDriver(booking) {
  if (booking.dispatch?.noDriverNotifiedAt) return;
  const claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, "dispatch.noDriverNotifiedAt": null },
    { $set: { "dispatch.noDriverNotifiedAt": new Date() } },
    { new: true }
  );
  if (!claimed) return;

  const cfg = dispatchConfig();
  await Notification.create({
    audience: "admin",
    type: "no_driver_available",
    title: "No driver available",
    message: `Booking ${booking.bookingId} (${booking.pickup} -> ${booking.destination}): no online ${booking.vehicleType} driver within ${cfg.maxKm} km.`,
    booking: booking._id,
    user: booking.user
  });

  await notify({
    audience: "admin",
    event: "no_driver_available",
    bookingId: booking.bookingId,
    phone: getAdminWhatsAppNumber(),
    email: getAdminEmail(),
    subject: `No driver available - ${booking.bookingId}`,
    body:
      `A ride is waiting and no driver could be found.\n` +
      `Booking: ${booking.bookingId}\n` +
      `Route: ${booking.pickup} -> ${booking.destination}\n` +
      `Vehicle: ${booking.vehicleType}\n` +
      `Searched: online drivers within ${cfg.maxKm} km\n` +
      `The ride is retried automatically for ${cfg.expireMinutes} minutes. You can also assign a driver manually from the admin Bookings page.`
  });
}

/**
 * Offers the booking to the next best driver. Uses conditional updates so it can
 * never overwrite a driver who accepted at the same moment.
 */
export async function offerToNext(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking || booking.status !== "pending") return null;

  const expectedDriver = booking.driver || null;
  const [best] = await findCandidates(booking);

  if (!best) {
    const cleared = await Booking.findOneAndUpdate(
      { _id: booking._id, status: "pending", driver: expectedDriver },
      { $set: { driver: null, driverName: "", driverContact: "", driverVehicleNumber: "", "dispatch.offeredAt": null } },
      { new: true }
    );
    if (cleared) await alertNoDriver(cleared);
    return null;
  }

  const driver = best.driver;
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: "pending", driver: expectedDriver },
    {
      $set: {
        driver: driver._id,
        driverName: driver.name,
        driverContact: driver.mobile,
        driverVehicleNumber: driver.vehicleNumber,
        "dispatch.offeredAt": new Date(),
        "dispatch.offeredDistanceKm": best.distanceKm
      },
      $inc: { "dispatch.attempts": 1 }
    },
    { new: true }
  );
  if (!updated) return null; // someone else changed the booking first

  await sendOffer(updated, driver, best.distanceKm);
  return { driver, distanceKm: best.distanceKm, booking: updated };
}

/** First dispatch for a new booking: place the pickup on the map, then offer it. */
export async function dispatchNewBooking(bookingId) {
  const booking = await Booking.findById(bookingId);
  if (!booking) return null;

  if (booking.pickupCoords?.lat == null) {
    const coords = await resolvePickupCoords(booking);
    if (coords) {
      booking.pickupCoords = coords;
      await booking.save();
    }
  }
  return offerToNext(bookingId);
}

let running = false;

/** Runs every 30 seconds: expire unanswered offers, retry unassigned rides, drop stale drivers. */
export async function runDispatchCycle() {
  if (running) return;
  running = true;
  try {
    const cfg = dispatchConfig();
    const now = Date.now();

    // 1. Offers nobody answered in time move to the next driver.
    const stale = await Booking.find({
      status: "pending",
      driver: { $ne: null },
      "dispatch.offeredAt": { $lt: new Date(now - cfg.offerSeconds * 1000) }
    });
    for (const booking of stale) {
      const slow = booking.driver;
      const moved = await Booking.findOneAndUpdate(
        { _id: booking._id, status: "pending", driver: slow },
        { $addToSet: { rejectedBy: slow } },
        { new: true }
      );
      if (!moved) continue;
      await Notification.create({
        audience: "driver",
        type: "request_expired",
        title: "Ride request expired",
        message: `Booking ${booking.bookingId} was passed to another driver because it was not answered in time.`,
        booking: booking._id,
        driver: slow
      });
      await offerToNext(booking._id);
    }

    // 2. Rides with no driver yet are retried (a driver may have just come online).
    const waiting = await Booking.find({
      status: "pending",
      driver: null,
      createdAt: { $gte: new Date(now - cfg.expireMinutes * 60 * 1000) }
    });
    for (const booking of waiting) {
      if (booking.pickupCoords?.lat == null) {
        const coords = await resolvePickupCoords(booking);
        if (coords) await Booking.updateOne({ _id: booking._id }, { $set: { pickupCoords: coords } });
      }
      await offerToNext(booking._id);
    }

    // 3. Rides that never found a driver are closed, and the rider is told honestly.
    const expired = await Booking.find({
      status: "pending",
      driver: null,
      createdAt: { $lt: new Date(now - cfg.expireMinutes * 60 * 1000) }
    }).populate("user", "name email phone");
    for (const booking of expired) {
      const closed = await Booking.findOneAndUpdate(
        { _id: booking._id, status: "pending", driver: null },
        { $set: { status: "cancelled", cancellationReason: "No driver was available" } },
        { new: true }
      );
      if (!closed) continue;
      await Notification.create({
        audience: "user",
        type: "booking_cancelled",
        title: "No driver available",
        message: `Sorry, no driver was available for ${booking.bookingId}, so it was cancelled. You were not charged. Please try again in a few minutes.`,
        booking: booking._id,
        user: booking.user?._id
      });
      await notify({
        audience: "user",
        event: "no_driver_available",
        bookingId: booking.bookingId,
        phone: booking.customerPhone || booking.user?.phone || "",
        email: booking.user?.email,
        subject: `We could not find a driver - ${booking.bookingId}`,
        cta: { label: "Book again", url: `${getAppUrl()}/dashboard` },
        body:
          `Sorry, we could not find a driver for your ride.\n` +
          `Booking: ${booking.bookingId}\n` +
          `Route: ${booking.pickup} -> ${booking.destination}\n` +
          `Charge: none, the booking was cancelled automatically.\n` +
          `Please try again in a few minutes, or reply to this email and we will help.`
      });
    }

    // 4. Drivers whose phone stopped reporting are shown offline.
    await Driver.updateMany(
      { isOnline: true, "location.updatedAt": { $lt: new Date(now - cfg.freshMinutes * 60 * 1000) } },
      { $set: { isOnline: false } }
    );
  } catch (error) {
    console.error("Dispatch cycle failed:", error.message);
  } finally {
    running = false;
  }
}

export function startDispatchWorker() {
  const timer = setInterval(runDispatchCycle, 30 * 1000);
  timer.unref();
  console.log("Dispatch worker started (nearest driver first).");
}
