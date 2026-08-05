import Booking from "../models/Booking.js";
import Payment from "../models/Payment.js";
import Notification from "../models/Notification.js";
import Driver from "../models/Driver.js";
import { estimateRoute, buildBookingId } from "../utils/bookingMath.js";
import {
  buildBookingTracking,
  buildCoordinatesLink,
  getAdminEmail,
  getAdminWhatsAppNumber
} from "../utils/messaging.js";
import { notifyAll } from "../utils/notify.js";
import { resolvePaymentPlan } from "../utils/paymentMode.js";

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

function paymentLabel(booking) {
  return booking.paymentChoice === "online" ? "Online" : "Cash to driver";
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
    pickupLocation: rawPickupLocation
  } = req.body;

  if (!pickup || !destination || !vehicleType) {
    return res.status(400).json({ message: "Pickup, destination and vehicle type are required." });
  }

  const plan = resolvePaymentPlan(paymentMethod);
  const route = await estimateRoute(pickup, destination, vehicleType);
  const bookingId = await nextBookingId();
  const { bookingDate, bookingTime } = buildTimeStampParts();
  const coordinates = readCoordinates(rawPickupLocation);

  const booking = await Booking.create({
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
    provider: plan.choice === "cash" ? "cash" : "razorpay"
  });

  // Try to put a driver on the ride straight away.
  const matchingDriver = await Driver.findOne({
    status: { $in: ["approved", "active"] },
    vehicleType
  }).sort({ rating: -1, totalRides: 1 });

  if (matchingDriver) {
    booking.driver = matchingDriver._id;
    booking.driverName = matchingDriver.name;
    booking.driverContact = matchingDriver.mobile;
    booking.driverVehicleNumber = matchingDriver.vehicleNumber;
    await booking.save();
  }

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
        `Driver: ${matchingDriver ? `${matchingDriver.name} - ${matchingDriver.mobile}` : "Not assigned yet"}\n` +
        `Route map: ${tracking.routeLink}`
    },
    {
      audience: "user",
      event: "booking_created",
      bookingId: booking.bookingId,
      phone: booking.customerPhone,
      email: req.user.email,
      subject: `Your ride is booked - ${booking.bookingId}`,
      smsBody: `Ride ${booking.bookingId} booked: ${routeLine}. Rs ${booking.totalAmount} (${paymentLabel(booking)}).${matchingDriver ? ` Driver ${matchingDriver.name} ${matchingDriver.mobile}.` : " Driver being assigned."}`,
      body:
        `Your Chalo Omkareshwar ride is booked.\n` +
        `Booking ID: ${booking.bookingId}\n` +
        `Route: ${routeLine}\n` +
        `${fareLine}\n` +
        `${plan.note}\n` +
        (matchingDriver
          ? `Driver: ${matchingDriver.name} (${matchingDriver.mobile}), vehicle ${matchingDriver.vehicleNumber}.\n`
          : `We are assigning a driver and will update you shortly.\n`) +
        `Track route: ${tracking.routeLink}`
    }
  ];

  if (matchingDriver) {
    await Notification.create({
      audience: "driver",
      type: "new_booking_request",
      title: "New Ride Request",
      message: `Booking ${booking.bookingId} is waiting for your response.`,
      booking: booking._id,
      user: req.user._id,
      driver: matchingDriver._id
    });

    messages.push({
      audience: "driver",
      event: "booking_assigned",
      bookingId: booking.bookingId,
      phone: matchingDriver.mobile,
      email: matchingDriver.email,
      subject: `New ride request - ${booking.bookingId}`,
      smsBody: `New ride ${booking.bookingId}: ${routeLine}. Rs ${booking.totalAmount}. Customer ${booking.customerPhone || "-"}.${tracking.pickupPinLink ? ` Location: ${tracking.pickupPinLink}` : ""}`,
      body:
        `NEW RIDE REQUEST\n` +
        `Booking ID: ${booking.bookingId}\n` +
        `Pickup: ${booking.pickup}\n` +
        `Drop: ${booking.destination}\n` +
        `${fareLine}\n` +
        `Customer: ${booking.customerName || "Guest"} (${booking.customerPhone || "number not shared"})\n` +
        (tracking.pickupPinLink ? `Customer location: ${tracking.pickupPinLink}\n` : "") +
        `Route map: ${tracking.routeLink}\n` +
        `Open your driver dashboard to accept or reject this ride.`
    });
  }

  await notifyAll(messages);

  res.status(201).json({
    booking,
    payment: {
      choice: plan.choice,
      requiresCheckout: plan.requiresCheckout,
      testMode: Boolean(plan.testMode),
      note: plan.note
    }
  });
}

export async function estimateBooking(req, res) {
  const { pickup, destination, vehicleType = "cab" } = req.body;
  if (!pickup || !destination) {
    return res.status(400).json({ message: "Pickup and destination are required." });
  }

  const route = await estimateRoute(pickup, destination, vehicleType);
  res.json({ estimate: route });
}

export async function getMyBookings(req, res) {
  const bookings = await Booking.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .populate("driver", "name mobile vehicleType vehicleNumber rating");

  res.json({ bookings });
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

  if (["driver_assigned", "driver_reached", "ride_started"].includes(booking.status)) {
    booking.cancellationFee = Math.max(20, Math.round(booking.totalAmount * 0.15));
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
    .populate("driver", "name mobile vehicleType vehicleNumber rating")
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
    booking,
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
