import Booking from "../models/Booking.js";
import Payment from "../models/Payment.js";
import Notification from "../models/Notification.js";
import Driver from "../models/Driver.js";
import { estimateRoute, buildBookingId } from "../utils/bookingMath.js";
import {
  buildBookingTracking,
  buildCoordinatesLink,
  buildTrackingCta,
  describeDriverForRider,
  getAdminEmail,
  getAdminWhatsAppNumber
} from "../utils/messaging.js";
import { notifyAll } from "../utils/notify.js";
import crypto from "node:crypto";
import { dispatchNewBooking, nearbyDrivers } from "../utils/dispatch.js";
import { routeBetween } from "../utils/maps.js";
import { reportServerError } from "../utils/monitor.js";
import { getActiveQr, resolvePaymentPlan } from "../utils/paymentMode.js";
import { readQuote, signQuote } from "../utils/commission.js";

function buildTimeStampParts(date = new Date()) {
  return {
    bookingDate: date.toLocaleDateString("en-IN"),
    bookingTime: date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })
  };
}

function readCoordinates(input) {
  const lat = Number(input?.lat);
  const lng = Number(input?.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;

  const accuracy = Number(input?.accuracy);
  return { lat, lng, accuracy: Number.isFinite(accuracy) ? accuracy : null };
}

/**
 * A ride is first only OFFERED to a driver. Until the driver accepts, the rider
 * must not see that driver's name, number or position, so they are removed here.
 */
export function hidePendingDriver(booking) {
  const plain = booking?.toObject ? booking.toObject() : { ...booking };
  if (!plain) return plain;

  // The rider only ever sees the total fare: no commission and no fare breakdown, not even in the raw response.
  for (const key of ["baseFare", "distanceFare", "convenienceFee", "taxes", "commissionPercent", "commissionAmount", "driverEarning"]) delete plain[key];

  // The start PIN is only useful (and only shown) while the driver is on the way to the pickup.
  if (!["driver_assigned", "driver_reached"].includes(plain.status)) delete plain.startPin;

  if (plain.status !== "pending") return plain;
  return {
    ...plain,
    driver: null,
    driverName: "",
    driverContact: "",
    driverVehicleNumber: "",
    driverLocation: { lat: null, lng: null, accuracy: null, updatedAt: null },
    rejectedBy: undefined,
    dispatch: undefined
  };
}

const validCoords = (point) =>
  point && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng)) && Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180
    ? { lat: Number(point.lat), lng: Number(point.lng) }
    : null;

function paymentLabel(booking) {
  if (booking.paymentChoice === "online") return "Online";
  if (booking.paymentChoice === "qr") return "QR / UPI payment";
  return "Cash to driver";
}

/**
 * Generates the next booking reference. A plain document count collides as soon
 * as two people book at the same moment or an old booking is deleted, so the
 * highest existing serial for the current year is used instead.
 */
async function nextBookingId() {
  const year = new Date().getFullYear();
  const latest = await Booking.findOne({ bookingId: new RegExp(`^CO-${year}-`) })
    .sort({ bookingId: -1 })
    .select("bookingId")
    .lean();

  const lastSerial = latest ? Number(String(latest.bookingId).split("-").pop()) : 0;
  return buildBookingId(Number.isFinite(lastSerial) ? lastSerial + 1 : 1);
}

export async function createBooking(req, res) {
  const {
    pickup,
    destination,
    vehicleType,
    notes = "",
    paymentMethod = "cash",
    shareLocation = false,
    pickupLocation: rawPickupLocation,
    pickupCoords: rawPickupCoords,
    destinationCoords: rawDestinationCoords
  } = req.body;

  if (!pickup || !destination || !vehicleType) {
    return res.status(400).json({ message: "Pickup, destination and vehicle type are required." });
  }

  const plan = await resolvePaymentPlan(paymentMethod, { kind: "ride" });
  if (plan.unavailable) {
    return res.status(400).json({ message: plan.message, comingSoon: Boolean(plan.comingSoon) });
  }

  // With confirmed map points the fare comes from the real road distance.
  const pickupPoint = validCoords(rawPickupCoords);
  const destinationPoint = validCoords(rawDestinationCoords);
  const realRoute = pickupPoint && destinationPoint ? await routeBetween(pickupPoint, destinationPoint) : null;
  let route = await estimateRoute(pickup, destination, vehicleType, realRoute);

  // The fare the rider saw is the fare they pay. A genuine, unexpired quote for this exact trip locks it in;
  // without one, a fare that now differs from the screen is refused instead of silently changed.
  const lockedFare = pickupPoint && destinationPoint ? readQuote(req.body.quote, { vehicleType, pickup: pickupPoint, destination: destinationPoint }) : null;
  if (lockedFare) {
    route = { ...route, ...lockedFare };
  } else if (req.body.expectedAmount !== undefined && Number(req.body.expectedAmount) !== route.totalAmount) {
    return res.status(409).json({
      message: `The fare changed from Rs ${Number(req.body.expectedAmount)} to Rs ${route.totalAmount}. Please check the new fare and confirm again.`,
      newAmount: route.totalAmount,
      fareChanged: true
    });
  }
  const bookingId = await nextBookingId();
  const { bookingDate, bookingTime } = buildTimeStampParts();
  const coordinates = readCoordinates(rawPickupLocation);

  let booking = await Booking.create({
    bookingId,
    user: req.user._id,
    customerName: req.user.name || "",
    customerPhone: req.user.phone || "",
    pickup,
    destination,
    vehicleType,
    routeName: route.routeName,
    distanceKm: route.distanceKm,
    estimatedTimeMinutes: route.timeMinutes,
    bookingDate,
    bookingTime,
    notes,
    pickupCoords: pickupPoint ? { ...pickupPoint, source: "rider_pin" } : undefined,
    destinationCoords: destinationPoint || undefined,
    routeGeometry: realRoute?.geometry || [],
    startPin: String(crypto.randomInt(0, 10000)).padStart(4, "0"),
    shareLocation: Boolean(shareLocation) && Boolean(coordinates),
    pickupLocation: coordinates ? { ...coordinates, capturedAt: new Date() } : undefined,
    liveLocation: coordinates ? { ...coordinates, updatedAt: new Date() } : undefined,
    baseFare: route.baseFare,
    distanceFare: route.distanceFare,
    convenienceFee: route.convenienceFee,
    taxes: route.taxes,
    totalAmount: route.totalAmount,
    paymentMethod: plan.storedMethod,
    paymentChoice: plan.choice,
    paymentStatus: plan.paymentStatus,
    status: "pending"
  });

  await Payment.create({
    booking: booking._id,
    bookingId,
    user: req.user._id,
    amount: route.totalAmount,
    paymentMethod: plan.storedMethod,
    status: "pending",
    currency: process.env.PAYMENT_CURRENCY || "inr",
    provider: plan.choice === "cash" ? "cash" : plan.choice === "qr" ? "qr" : "razorpay"
  });

  // The rider gets an instant answer. Finding the nearest driver (map lookup) and sending the emails
  // continue in the background, so a slow map or mail service never makes booking feel stuck.
  const bookingForResponse = booking;
  const background = (async () => {
    // Find the nearest available driver (nearest first, within the dispatch radius).
    const offer = await dispatchNewBooking(booking._id);
    const offered = offer?.driver || null;
    booking = await Booking.findById(booking._id);

    const tracking = buildBookingTracking(booking);
    const fareLine = `Fare: Rs ${booking.totalAmount} (${paymentLabel(booking)})`;
    const routeLine = `${booking.pickup} -> ${booking.destination}`;

    await Notification.create({
      audience: "admin",
      type: "new_booking",
      title: "New Booking",
      message: `New booking ${booking.bookingId} for ${routeLine}.`,
      booking: booking._id,
      user: req.user._id
    });

    await Notification.create({
      audience: "user",
      type: "booking_created",
      title: "Booking Confirmed",
      message: `Your booking ${booking.bookingId} for ${routeLine} is confirmed.`,
      booking: booking._id,
      user: req.user._id
    });

    const messages = [
      {
        audience: "admin",
        event: "booking_created",
        bookingId: booking.bookingId,
        phone: getAdminWhatsAppNumber(),
        email: getAdminEmail(),
        subject: `New ride booked - ${booking.bookingId}`,
        smsBody: `New ride ${booking.bookingId}: ${routeLine}. Rs ${booking.totalAmount} (${paymentLabel(booking)}). Customer ${booking.customerPhone || "-"}.`,
        body:
          `NEW RIDE BOOKED\n` +
          `Booking ID: ${booking.bookingId}\n` +
          `Route: ${routeLine}\n` +
          `Vehicle: ${booking.vehicleType}\n` +
          `Distance: ${booking.distanceKm} km | ETA ${booking.estimatedTimeMinutes} min\n` +
          `${fareLine}\n` +
          `Customer: ${booking.customerName || "Guest"} (${booking.customerPhone || req.user.email})\n` +
          `Dispatch: ${offered ? `offered to ${offered.name} (${offer.distanceKm != null ? `${offer.distanceKm.toFixed(1)} km from pickup` : "distance unknown"})` : "no online driver nearby yet - retrying automatically"}\n` +
          `Route map: ${tracking.routeLink}`
      },
      {
        audience: "user",
        event: "booking_created",
        bookingId: booking.bookingId,
        phone: booking.customerPhone,
        email: req.user.email,
        subject: `Your ride is booked - ${booking.bookingId}`,
        cta: buildTrackingCta(),
        smsBody: `Ride ${booking.bookingId} booked: ${routeLine}. Rs ${booking.totalAmount} (${paymentLabel(booking)}). We are finding a driver near you.`,
        body:
          `Your Chalo Omkareshwar ride is booked. We will email you again when the driver accepts.\n` +
          `Booking ID: ${booking.bookingId}\n` +
          `Pickup: ${booking.pickup}\n` +
          `Drop: ${booking.destination}\n` +
          `Vehicle: ${booking.vehicleType}\n` +
          `Distance: ${booking.distanceKm} km | ETA ${booking.estimatedTimeMinutes} min\n` +
          `Fare: Rs ${booking.totalAmount}\n` +
          `Payment: ${paymentLabel(booking)}\n` +
          `${plan.note}\n` +
          `We are finding the nearest driver and will email you their name, number and location as soon as one accepts.\n` +
          `Route map: ${tracking.routeLink}\n` +
          `Reply to this email if you need to change anything.`
      }
    ];


    await notifyAll(messages);
  })();
  background.catch((error) => {
    console.error("Ride dispatch/notification failed:", error);
    reportServerError(error, null, "backend");
  });

  res.status(201).json({
    booking: hidePendingDriver(bookingForResponse),
    payment: {
      choice: plan.choice,
      requiresCheckout: plan.requiresCheckout,
      note: plan.note,
      amount: booking.totalAmount,
      qr: plan.qr || null
    }
  });
}

export async function estimateBooking(req, res) {
  const { pickup, destination, vehicleType = "cab" } = req.body;
  if (!pickup || !destination) {
    return res.status(400).json({ message: "Pickup and destination are required." });
  }

  const pickupPoint = validCoords(req.body.pickupCoords);
  const destinationPoint = validCoords(req.body.destinationCoords);
  const realRoute = pickupPoint && destinationPoint ? await routeBetween(pickupPoint, destinationPoint) : null;

  if (req.body.vehicleType === "all" || req.body.all) {
    const types = ["bike", "auto", "cab", "traveller"];
    const options = {};
    for (const type of types) {
      const fare = await estimateRoute(pickup, destination, type, realRoute);
      const near = pickupPoint ? await nearbyDrivers({ ...pickupPoint, vehicleType: type, radiusKm: Number(process.env.DISPATCH_MAX_KM || 10) }) : [];
      const { baseFare, distanceFare, convenienceFee, taxes, ...visibleFare } = fare; // parts stay inside the signed quote only
      options[type] = {
        ...visibleFare,
        driversNearby: near.length,
        nearestKm: near[0]?.distanceKm ?? null,
        quote: pickupPoint && destinationPoint ? signQuote({ vehicleType: type, pickup: pickupPoint, destination: destinationPoint, fare }) : null
      };
    }
    return res.json({ options, route: realRoute });
  }

  const { baseFare, distanceFare, convenienceFee, taxes, ...visibleRoute } = await estimateRoute(pickup, destination, vehicleType, realRoute);
  res.json({ estimate: visibleRoute, route: realRoute });
}

export async function getMyBookings(req, res) {
  const bookings = await Booking.find({ user: req.user._id })
    .select("+startPin")
    .sort({ createdAt: -1 })
    .populate("driver", "name mobile vehicleType vehicleNumber rating ratingCount");

  res.json({ bookings: bookings.map(hidePendingDriver) });
}

const ACTIVE_RIDE_STATUSES = ["pending", "driver_assigned", "driver_reached", "ride_started"];

/**
 * Receives the rider's current position while a ride is in progress so the
 * assigned driver can follow an up-to-date pin instead of the original pickup.
 */
export async function updateBookingLocation(req, res) {
  const coordinates = readCoordinates(req.body);
  if (!coordinates) {
    return res.status(400).json({ message: "Valid lat and lng values are required." });
  }

  const booking = await Booking.findOne({ bookingId: req.params.bookingId, user: req.user._id });
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (!ACTIVE_RIDE_STATUSES.includes(booking.status)) {
    return res.status(409).json({ message: "This ride is no longer active." });
  }

  booking.liveLocation = { ...coordinates, updatedAt: new Date() };
  booking.shareLocation = true;
  await booking.save();

  res.json({
    liveLocation: booking.liveLocation,
    mapsLink: buildCoordinatesLink(coordinates.lat, coordinates.lng)
  });
}

export async function cancelBooking(req, res) {
  const booking = await Booking.findOne({ _id: req.params.id, user: req.user._id }).populate("driver", "name mobile email");

  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (booking.status === "cancelled") {
    return res.status(409).json({ message: "This booking is already cancelled." });
  }

  if (["ride_started", "ride_completed", "payment_settled"].includes(booking.status)) {
    return res.status(409).json({ message: "A ride that has already started cannot be cancelled. Please speak to your driver or contact support." });
  }

  if (booking.status === "driver_assigned" || booking.status === "driver_reached") {
    const minimum = Number(process.env.CANCELLATION_FEE_MIN || 20);
    const percent = Number(process.env.CANCELLATION_FEE_PERCENT || 15);
    booking.cancellationFee = Math.max(minimum, Math.round((booking.totalAmount * percent) / 100));
  }

  booking.status = "cancelled";
  await booking.save();

  await Notification.create({
    audience: "user",
    type: "booking_cancelled",
    title: "Booking Cancelled",
    message: `Your booking ${booking.bookingId} has been cancelled.`,
    booking: booking._id,
    user: req.user._id
  });

  const cancelLine = `Booking ${booking.bookingId} (${booking.pickup} -> ${booking.destination}) was cancelled by the customer.`;

  await notifyAll([
    {
      audience: "admin",
      event: "booking_cancelled",
      bookingId: booking.bookingId,
      phone: getAdminWhatsAppNumber(),
      email: getAdminEmail(),
      subject: `Booking cancelled - ${booking.bookingId}`,
      body: cancelLine
    },
    booking.driver && {
      audience: "driver",
      event: "booking_cancelled",
      bookingId: booking.bookingId,
      phone: booking.driver.mobile,
      email: booking.driver.email,
      subject: `Booking cancelled - ${booking.bookingId}`,
      body: cancelLine
    },
    {
      audience: "user",
      event: "booking_cancelled",
      bookingId: booking.bookingId,
      phone: booking.customerPhone,
      email: req.user.email,
      subject: `Your booking is cancelled - ${booking.bookingId}`,
      body:
        `Your booking ${booking.bookingId} is cancelled.` +
        (booking.cancellationFee ? ` A cancellation fee of Rs ${booking.cancellationFee} applies.` : "")
    }
  ]);

  res.json({ booking });
}

export async function getBookingDetails(req, res) {
  const booking = await Booking.findOne({ bookingId: req.params.bookingId, user: req.user._id })
    .select("+startPin")
    .populate("driver", "name mobile vehicleType vehicleNumber rating ratingCount")
    .populate("user", "name email phone");

  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const tracking = buildBookingTracking(booking);
  const statusFlow = [
    { key: "pending", label: "Booking Created" },
    { key: "driver_assigned", label: "Driver Assigned" },
    { key: "driver_reached", label: "Driver Reached" },
    { key: "ride_started", label: "Ride Started" },
    { key: "ride_completed", label: "Ride Completed" },
    { key: "payment_settled", label: "Payment Settled" }
  ];

  res.json({
    booking: hidePendingDriver(booking),
    tracking,
    statusFlow,
    maps: {
      pickup: tracking.pickupLink,
      destination: tracking.destinationLink,
      route: tracking.routeLink
    }
  });
}

export async function getBookingFeed(req, res) {
  const bookings = await Booking.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .populate("driver", "name mobile vehicleType vehicleNumber rating");

  const feed = bookings.map((booking) => ({
    bookingId: booking.bookingId,
    status: booking.status,
    statusLabel: booking.status.replace(/_/g, " "),
    totalAmount: booking.totalAmount,
    paymentChoice: booking.paymentChoice,
    paymentStatus: booking.paymentStatus,
    bookingDate: booking.bookingDate,
    bookingTime: booking.bookingTime,
    pickup: booking.pickup,
    destination: booking.destination,
    driverName: booking.driverName || booking.driver?.name || "",
    driverContact: booking.driverContact || booking.driver?.mobile || "",
    driverVehicleNumber: booking.driverVehicleNumber || booking.driver?.vehicleNumber || "",
    estimatedTimeMinutes: booking.estimatedTimeMinutes,
    distanceKm: booking.distanceKm
  }));

  res.json({ feed });
}

/**
 * Lets the rider start or stop sharing their position with the driver. Sharing
 * is opt-in per ride; stopping clears the pin so the driver never sees a stale one.
 */
export async function setLocationSharing(req, res) {
  const booking = await Booking.findOne({ bookingId: req.params.bookingId, user: req.user._id });
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const share = Boolean(req.body?.share);
  booking.shareLocation = share;
  if (!share) {
    booking.liveLocation = { lat: null, lng: null, accuracy: null, updatedAt: null };
  }
  await booking.save();

  res.json({ shareLocation: booking.shareLocation });
}

/** Lets the rider switch between cash and QR payment until the ride is paid. */
export async function setBookingPaymentMethod(req, res) {
  const booking = await Booking.findOne({ bookingId: req.params.bookingId, user: req.user._id });
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (booking.paymentStatus === "paid") {
    return res.status(409).json({ message: "This booking is already paid." });
  }
  if (booking.status === "cancelled") {
    return res.status(409).json({ message: "This booking is cancelled." });
  }

  const plan = await resolvePaymentPlan(req.body?.paymentMethod, { kind: "ride" });
  if (plan.unavailable) {
    return res.status(400).json({ message: plan.message, comingSoon: Boolean(plan.comingSoon) });
  }
  if (plan.requiresCheckout) {
    return res.status(400).json({ message: "Please choose cash or the QR code." });
  }

  booking.paymentChoice = plan.choice;
  booking.paymentMethod = plan.storedMethod;
  if (plan.choice === "cash") {
    booking.paymentReference = "";
    booking.paymentReportedAt = null;
  }
  await booking.save();

  await Payment.findOneAndUpdate(
    { bookingId: booking.bookingId },
    { paymentMethod: plan.storedMethod, provider: plan.choice },
    { new: true }
  );

  res.json({ booking, payment: { choice: plan.choice, note: plan.note, amount: booking.totalAmount, qr: plan.qr || null } });
}

/**
 * The rider types the UTR / transaction number after paying through the QR code.
 * The admin or driver checks it against the bank/UPI app and confirms the payment.
 */
export async function reportBookingPayment(req, res) {
  const reference = String(req.body?.reference || "").trim();
  if (reference.length < 6) {
    return res.status(400).json({ message: "Enter the transaction / UTR number from your UPI app (at least 6 characters)." });
  }

  const booking = await Booking.findOne({ bookingId: req.params.bookingId, user: req.user._id });
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }
  if (booking.paymentStatus === "paid") {
    return res.status(409).json({ message: "This booking is already paid." });
  }
  if (booking.status === "cancelled") {
    return res.status(409).json({ message: "This booking is cancelled." });
  }
  if (booking.paymentChoice !== "qr") {
    booking.paymentChoice = "qr";
    booking.paymentMethod = "qr";
  }

  booking.paymentReference = reference.slice(0, 80);
  booking.paymentReportedAt = new Date();
  await booking.save();

  await Payment.findOneAndUpdate(
    { bookingId: booking.bookingId },
    { paymentMethod: "qr", provider: "qr", transactionId: booking.paymentReference },
    { new: true }
  );

  await Notification.create({
    audience: "admin",
    type: "payment_reported",
    title: "QR payment reported",
    message: `${booking.customerName || "A customer"} reported a QR payment of Rs ${booking.totalAmount} for ${booking.bookingId} (ref ${booking.paymentReference}).`,
    booking: booking._id,
    user: req.user._id
  });

  if (booking.driver) {
    await Notification.create({
      audience: "driver",
      type: "payment_reported",
      title: "Rider paid by QR",
      message: `Booking ${booking.bookingId}: rider reported a QR payment (ref ${booking.paymentReference}). Check your UPI app and confirm.`,
      booking: booking._id,
      driver: booking.driver
    });
  }

  await notifyAll([
    {
      audience: "admin",
      event: "payment_reported",
      bookingId: booking.bookingId,
      phone: getAdminWhatsAppNumber(),
      email: getAdminEmail(),
      subject: `QR payment reported - ${booking.bookingId}`,
      body: `Rider reported a QR payment of Rs ${booking.totalAmount} for ${booking.bookingId}. Reference: ${booking.paymentReference}. Please verify and mark it received.`
    }
  ]);

  res.json({ booking, message: "Thanks! We will confirm your payment shortly." });
}

/** Real online drivers near a point, so the rider's map shows actual captains (never invented ones). */
export async function getNearbyDrivers(req, res) {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.status(400).json({ message: "lat and lng are required." });
  }
  const vehicleType = ["bike", "auto", "cab", "traveller"].includes(req.query.vehicleType) ? req.query.vehicleType : undefined;
  const radiusKm = Math.min(Number(req.query.radiusKm) || 10, 25);
  // Every online captain, however far, so the rider can be told exactly who is online and how far they are.
  const allOnline = await nearbyDrivers({ lat, lng, radiusKm: 20000 });
  const nearestByType = {};
  for (const driver of allOnline) if (nearestByType[driver.vehicleType] == null) nearestByType[driver.vehicleType] = driver.distanceKm;
  const everyone = allOnline.filter((driver) => driver.distanceKm <= radiusKm);
  const drivers = vehicleType ? everyone.filter((driver) => driver.vehicleType === vehicleType) : everyone;
  const otherTypes = {};
  for (const driver of everyone) if (driver.vehicleType !== vehicleType) otherTypes[driver.vehicleType] = (otherTypes[driver.vehicleType] || 0) + 1;
  res.json({ drivers, count: drivers.length, otherTypes, nearestByType, radiusKm });
}

/** Rider rates the driver (1-5 stars) once the ride is over. The driver's average is updated. */
export async function rateBooking(req, res) {
  const stars = Math.round(Number(req.body?.stars));
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ message: "Choose a rating from 1 to 5 stars." });
  }
  const comment = String(req.body?.comment || "").trim().slice(0, 500);

  const booking = await Booking.findOne({ bookingId: req.params.bookingId, user: req.user._id });
  if (!booking) return res.status(404).json({ message: "Booking not found." });
  if (!["ride_completed", "payment_settled"].includes(booking.status)) {
    return res.status(409).json({ message: "You can rate the driver after the ride is complete." });
  }
  if (booking.rating?.ratedAt) return res.status(409).json({ message: "You already rated this ride." });
  if (!booking.driver) return res.status(409).json({ message: "This ride had no driver to rate." });

  booking.rating = { stars, comment, ratedAt: new Date() };
  await booking.save();

  const driver = await Driver.findById(booking.driver);
  if (driver) {
    const count = driver.ratingCount || 0;
    driver.rating = Math.round((((driver.rating || 0) * count + stars) / (count + 1)) * 100) / 100;
    driver.ratingCount = count + 1;
    await driver.save();

    await Notification.create({
      audience: "driver",
      type: "ride_rated",
      title: "You got a rating",
      message: `${booking.customerName || "A rider"} rated ride ${booking.bookingId} ${stars} out of 5${comment ? `: "${comment}"` : ""}.`,
      booking: booking._id,
      driver: driver._id
    });
  }

  res.json({ rating: booking.rating });
}
