import bcrypt from "bcryptjs";
import Driver from "../models/Driver.js";
import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { clearLoginFailures, lockedResponse, lockRemainingSeconds, recordLoginFailure } from "../middleware/security.js";
import { settleBookingPayment } from "../utils/settlement.js";
import { dispatchConfig, offerToNext } from "../utils/dispatch.js";
import {
  buildBookingTracking,
  buildCoordinatesLink,
  getAdminEmail,
  getAdminWhatsAppNumber,
  normalizePhoneNumber,
  buildTrackingCta,
  describeDriverForRider
} from "../utils/messaging.js";

function parsePoint(input) {
  const lat = Number(input?.lat);
  const lng = Number(input?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const accuracy = Number(input?.accuracy);
  return { lat, lng, accuracy: Number.isFinite(accuracy) ? accuracy : null };
}

function riderPayLine(booking) {
  if (booking.paymentChoice === "qr") return "Pay by QR code (scan from My Bookings)";
  if (booking.paymentChoice === "online") return "Paid online";
  return "Pay cash to the driver";
}
import { notifyAll } from "../utils/notify.js";

const MIN_PASSWORD_LENGTH = 8;

/** Only vetted drivers may sign in; pending and rejected applications cannot. */
const LOGIN_ALLOWED_STATUSES = ["approved", "active"];

function buildDriverToken(driverId) {
  return jwt.sign({ id: driverId, role: "driver" }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function publicDriver(driver) {
  return {
    id: driver._id,
    name: driver.name,
    mobile: driver.mobile,
    email: driver.email,
    vehicleType: driver.vehicleType,
    vehicleNumber: driver.vehicleNumber,
    status: driver.status,
    rating: driver.rating,
    totalRides: driver.totalRides,
    earnings: driver.earnings
  };
}

export async function applyDriver(req, res) {
  const {
    name,
    mobile,
    email,
    address,
    vehicleType,
    vehicleNumber,
    licenseNumber,
    aadharNumber,
    experienceYears,
    password,
    documents = {}
  } = req.body;

  if (!name || !mobile || !email || !vehicleType || !vehicleNumber || !licenseNumber || !aadharNumber) {
    return res.status(400).json({ message: "All driver fields are required." });
  }

  if (!password || String(password).length < MIN_PASSWORD_LENGTH) {
    return res
      .status(400)
      .json({ message: `Choose a login password of at least ${MIN_PASSWORD_LENGTH} characters.` });
  }

  // Documents must be files uploaded through the private upload endpoint, not arbitrary links.
  const privateDoc = /^\/api\/private-media\/[0-9a-f]{24}$/;
  for (const [key, label] of [["driverPhoto", "your photo"], ["licenseCopy", "a copy of your driving licence"], ["rcBook", "the vehicle RC book"]]) {
    if (!privateDoc.test(String(documents[key] || ""))) {
      return res.status(400).json({ message: `Please upload ${label}.` });
    }
  }
  for (const key of ["aadharCard", "vehiclePhoto", "insuranceCopy"]) {
    if (documents[key] && !privateDoc.test(String(documents[key]))) {
      return res.status(400).json({ message: "Documents must be uploaded as files." });
    }
  }

  const normalizedMobile = String(mobile).trim();
  const existing = await Driver.findOne({
    $or: [{ mobile: normalizedMobile }, { licenseNumber: String(licenseNumber).trim() }]
  });

  if (existing) {
    return res
      .status(409)
      .json({ message: "An application already exists for this mobile number or licence." });
  }

  const driver = await Driver.create({
    name,
    mobile: normalizedMobile,
    email,
    address: address || "",
    vehicleType,
    vehicleNumber,
    licenseNumber,
    aadharNumber,
    experienceYears: Number(experienceYears || 0),
    password: await bcrypt.hash(String(password), 10),
    passwordUpdatedAt: new Date(),
    documents: {
      driverPhoto: documents.driverPhoto || "",
      licenseCopy: documents.licenseCopy || "",
      rcBook: documents.rcBook || "",
      aadharCard: documents.aadharCard || "",
      vehiclePhoto: documents.vehiclePhoto || "",
      insuranceCopy: documents.insuranceCopy || ""
    },
    status: "pending",
    user: req.user?._id || null
  });

  await Notification.create({
    audience: "admin",
    type: "new_driver_registration",
    title: "New Driver Registration",
    message: `${driver.name} submitted a driver application.`,
    driver: driver._id,
    user: req.user?._id || null
  });

  await notifyAll([
    {
      audience: "admin",
      event: "driver_application",
      phone: getAdminWhatsAppNumber(),
      email: getAdminEmail(),
      subject: `New driver application - ${driver.name}`,
      body:
        `NEW DRIVER APPLICATION\n` +
        `Name: ${driver.name}\n` +
        `Mobile: ${driver.mobile}\n` +
        `Email: ${driver.email}\n` +
        `Vehicle: ${driver.vehicleType} - ${driver.vehicleNumber}\n` +
        `Licence: ${driver.licenseNumber}\n` +
        `Review and approve this driver from the admin dashboard.`
    },
    {
      audience: "driver",
      event: "driver_application",
      phone: driver.mobile,
      email: driver.email,
      subject: "We received your driver application",
      body:
        `Hi ${driver.name}, your Chalo Omkareshwar driver application is received.\n` +
        `We will review your documents and notify you once your account is approved.\n` +
        `After approval, sign in at the driver login using your mobile number and the password you chose.`
    }
  ]);

  res.status(201).json({ driver: publicDriver(driver) });
}

export async function getMyDriverProfile(req, res) {
  const driver = await Driver.findOne({ user: req.user._id });
  res.json({ driver });
}

export async function loginDriver(req, res) {
  const { mobile, password } = req.body;

  if (!mobile || !password || typeof password !== "string") {
    return res.status(401).json({ message: "Mobile number and password are required." });
  }

  const normalizedMobile = String(mobile).trim();
  const lockKey = `driver:${normalizedMobile}`;
  const locked = lockRemainingSeconds(lockKey);
  if (locked) return lockedResponse(res, locked);
  const digitsOnly = normalizePhoneNumber(normalizedMobile).replace(/^\+\d{2}/, "");

  // Numbers are stored in whatever form the driver typed, so match both.
  const driver = await Driver.findOne({
    $or: [{ mobile: normalizedMobile }, { mobile: digitsOnly }]
  }).select("+password");

  // One generic message for every failure so this cannot be used to discover
  // which mobile numbers are registered.
  const invalid = () => {
    recordLoginFailure(lockKey);
    return res.status(401).json({ message: "Invalid mobile number or password." });
  };

  if (!driver) return invalid();

  if (!driver.password) {
    return res.status(403).json({
      message: "No login password is set for this account. Ask the admin to send you a login password.",
      needsPassword: true
    });
  }

  const matched = await bcrypt.compare(String(password), driver.password);
  if (!matched) return invalid();
  clearLoginFailures(lockKey);

  if (!LOGIN_ALLOWED_STATUSES.includes(driver.status)) {
    return res.status(403).json({
      message:
        driver.status === "rejected"
          ? "This driver application was rejected."
          : "Your driver account is still under review. You will be notified once it is approved."
    });
  }

  const token = buildDriverToken(driver._id);
  res.json({ token, driver: publicDriver(driver) });
}

/** Lets a signed-in driver replace the password they were issued. */
export async function changeDriverPassword(req, res) {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: "Current and new password are required." });
  }

  if (String(newPassword).length < MIN_PASSWORD_LENGTH) {
    return res
      .status(400)
      .json({ message: `New password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
  }

  const driver = await Driver.findById(req.driver._id).select("+password");
  if (!driver?.password) {
    return res.status(400).json({ message: "No password is set for this account." });
  }

  const matched = await bcrypt.compare(String(currentPassword), driver.password);
  if (!matched) {
    return res.status(400).json({ message: "Current password is incorrect." });
  }

  driver.password = await bcrypt.hash(String(newPassword), 10);
  driver.passwordUpdatedAt = new Date();
  await driver.save();

  await notifyAll([
    {
      audience: "driver",
      event: "driver_password_changed",
      phone: driver.mobile,
      email: driver.email,
      subject: "Your driver password was changed",
      body:
        `Hi ${driver.name}, your Chalo Omkareshwar driver password was just changed.\n` +
        `If this was not you, contact the admin immediately.`
    }
  ]);

  res.json({ success: true, message: "Password updated successfully." });
}

export async function getDriverDashboard(req, res) {
  const driver = req.driver;
  const bookings = await Booking.find({ driver: driver._id })
    .populate("user", "name phone email")
    .sort({ createdAt: -1 });

  const activeBookings = bookings.filter((booking) => ["pending", "driver_assigned", "driver_reached", "ride_started"].includes(booking.status));
  const completedBookings = bookings.filter((booking) => booking.status === "ride_completed" || booking.status === "payment_settled");

  const stats = {
    todaysEarnings: completedBookings.reduce((sum, booking) => sum + booking.totalAmount, 0),
    weeklyEarnings: bookings.slice(0, 7).reduce((sum, booking) => sum + booking.totalAmount, 0),
    monthlyEarnings: bookings.slice(0, 30).reduce((sum, booking) => sum + booking.totalAmount, 0),
    totalEarnings: driver.earnings || 0,
    activeRequests: activeBookings.length,
    completedRides: completedBookings.length,
    avgRating: driver.rating || 0
  };

  res.json({ driver, bookings, stats });
}

export async function respondToBooking(req, res) {
  const { decision } = req.body;
  const allowed = ["accept", "reject"];
  if (!allowed.includes(decision)) {
    return res.status(400).json({ message: "Invalid decision." });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const booking = await Booking.findOne({ _id: req.params.id, driver: req.driver._id }).populate("user", "name phone email");
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (!["pending", "driver_assigned"].includes(booking.status)) {
    return res.status(409).json({ message: "This ride can no longer be accepted or rejected." });
  }

  let nextDriver = null;

  if (decision === "accept") {
    booking.status = "driver_assigned";
    booking.driverName = req.driver.name;
    booking.driverContact = req.driver.mobile;
    booking.driverVehicleNumber = req.driver.vehicleNumber;
    // The driver's phone position at the moment of accepting, so the rider's email can show where the driver is.
    const point = parsePoint(req.body?.location);
    if (point) booking.driverLocation = { ...point, updatedAt: new Date() };
  } else {
    // Pass the ride to the next nearest driver who has not already turned it down.
    booking.rejectedBy = [...(booking.rejectedBy || []), req.driver._id];
    booking.status = "pending";
    booking.driver = null;
    booking.driverName = "";
    booking.driverContact = "";
    booking.driverVehicleNumber = "";
  }

  await booking.save();

  if (decision === "reject") {
    const next = await offerToNext(booking._id);
    nextDriver = next?.driver || null;
  }

  await Notification.create({
    audience: "user",
    type: "driver_response",
    title: decision === "accept" ? "Driver Assigned" : "Driver Rejected Booking",
    message: decision === "accept"
      ? `Driver ${req.driver.name} accepted booking ${booking.bookingId}.`
      : `Driver rejected booking ${booking.bookingId}.`,
    booking: booking._id,
    user: booking.user._id,
    driver: req.driver._id
  });

  await Notification.create({
    audience: "driver",
    type: "driver_booking_action",
    title: "Booking Response Saved",
    message: `You ${decision === "accept" ? "accepted" : "rejected"} booking ${booking.bookingId}.`,
    booking: booking._id,
    driver: req.driver._id
  });

  const tracking = buildBookingTracking(booking);
  const riderPhone = booking.customerPhone || booking.user?.phone || "";
  const routeLine = `${booking.pickup} -> ${booking.destination}`;

  if (decision === "accept") {
    // The driver needs to reach the rider, so the rider's own pin is what goes
    // out here rather than the typed pickup text.
    const locationLink = tracking.liveLocationLink || tracking.pickupPinLink;

    await notifyAll([
      {
        audience: "driver",
        event: "booking_accepted",
        bookingId: booking.bookingId,
        phone: req.driver.mobile,
        email: req.driver.email,
        subject: `Ride accepted - ${booking.bookingId}`,
        smsBody:
          `Ride ${booking.bookingId}: ${booking.pickup} to ${booking.destination}. ` +
          `Customer ${booking.customerName || "Guest"} ${riderPhone || ""}. ` +
          (locationLink ? `Live location: ${locationLink}` : `Pickup: ${tracking.pickupLink}`),
        body:
          `RIDE ACCEPTED - ${booking.bookingId}\n` +
          `Customer: ${booking.customerName || booking.user?.name || "Guest"}` +
          (riderPhone ? ` (${riderPhone})` : "") +
          `\nPickup: ${booking.pickup}\n` +
          `Drop: ${booking.destination}\n` +
          `Fare: Rs ${booking.totalAmount} (${booking.paymentChoice === "online" ? "Online" : "Collect cash"})\n` +
          (locationLink
            ? `Customer live location: ${locationLink}\n`
            : `Customer has not shared a live location. Use pickup map: ${tracking.pickupLink}\n`) +
          `Route map: ${tracking.routeLink}`
      },
      {
        audience: "user",
        event: "driver_assigned",
        bookingId: booking.bookingId,
        phone: riderPhone,
        email: booking.user?.email,
        subject: `Your driver is on the way - ${booking.bookingId}`,
        cta: buildTrackingCta(),
        smsBody:
          `Driver confirmed for ${booking.bookingId}: ${req.driver.name} (${req.driver.mobile}), ` +
          `${req.driver.vehicleType} ${req.driver.vehicleNumber}. Fare Rs ${booking.totalAmount}.`,
        body:
          `Good news! ${req.driver.name} accepted your ride ${booking.bookingId} and is on the way to pick you up.\n` +
          `${describeDriverForRider(booking, req.driver)}\n` +
          `Pickup: ${booking.pickup}\n` +
          `Drop: ${booking.destination}\n` +
          `Fare: Rs ${booking.totalAmount}\n` +
          `Payment: ${riderPayLine(booking)}\n` +
          `Route map: ${tracking.routeLink}\n` +
          `You can call the driver or reply to this email if you need help.`
      },
      {
        audience: "admin",
        event: "driver_assigned",
        bookingId: booking.bookingId,
        phone: getAdminWhatsAppNumber(),
        email: getAdminEmail(),
        subject: `Driver accepted - ${booking.bookingId}`,
        body:
          `Driver accepted booking ${booking.bookingId}.\n` +
          `Route: ${routeLine}\n` +
          `Driver: ${req.driver.name} (${req.driver.mobile})`
      }
    ]);
  } else {
    await notifyAll([
      {
        audience: "user",
        event: "driver_rejected",
        bookingId: booking.bookingId,
        phone: riderPhone,
        email: booking.user?.email,
        subject: `Reassigning your driver - ${booking.bookingId}`,
        body: `Your booking ${booking.bookingId} needs a new driver. We are assigning someone else right away.`
      },
      {
        audience: "admin",
        event: "driver_rejected",
        bookingId: booking.bookingId,
        phone: getAdminWhatsAppNumber(),
        email: getAdminEmail(),
        subject: `Driver rejected - ${booking.bookingId}`,
        body: nextDriver
          ? `Driver ${req.driver.name} rejected booking ${booking.bookingId} (${routeLine}). It was offered to ${nextDriver.name}.`
          : `Driver ${req.driver.name} rejected booking ${booking.bookingId} (${routeLine}). No other driver is available, please assign one manually.`
      }
    ]);

  }

  res.json({ booking });
}

export async function getDriverBookings(req, res) {
  const bookings = await Booking.find({ driver: req.driver._id }).sort({ createdAt: -1 }).populate("user", "name phone email");
  res.json({ bookings });
}

/**
 * Latest position reported by the rider, so the driver dashboard can open an
 * up-to-date map pin instead of the address typed at booking time.
 */
export async function getBookingLiveLocation(req, res) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const booking = await Booking.findOne({ _id: req.params.id, driver: req.driver._id })
    .select("bookingId pickup liveLocation pickupLocation customerName customerPhone status")
    .lean();

  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const point = booking.liveLocation?.lat ? booking.liveLocation : booking.pickupLocation;

  res.json({
    bookingId: booking.bookingId,
    status: booking.status,
    hasLocation: Boolean(point?.lat),
    location: point || null,
    mapsLink: buildCoordinatesLink(point?.lat, point?.lng),
    updatedAt: booking.liveLocation?.updatedAt || booking.pickupLocation?.capturedAt || null
  });
}

const DRIVER_STATUS_FLOW = {
  driver_reached: ["driver_assigned"],
  ride_started: ["driver_assigned", "driver_reached"],
  ride_completed: ["ride_started"]
};

const STATUS_MESSAGES = {
  driver_reached: {
    title: "Driver Arrived",
    text: (b) => `Your driver ${b.driverName || ""} has reached the pickup point for ${b.bookingId}.`,
    email: (b) =>
      `Your driver has reached your pickup point. Please meet them now.\nBooking: ${b.bookingId}\nPickup: ${b.pickup}\n${describeDriverForRider(b)}`
  },
  ride_started: {
    title: "Ride Started",
    text: (b) => `Your ride ${b.bookingId} has started.`,
    email: (b) =>
      `Your ride has started. Have a safe journey!\nBooking: ${b.bookingId}\nRoute: ${b.pickup} -> ${b.destination}\n${describeDriverForRider(b)}`
  },
  ride_completed: {
    title: "Ride Completed",
    text: (b) => `Your ride ${b.bookingId} is complete. Total fare Rs ${b.totalAmount}.`,
    email: (b) =>
      `Your ride is complete. Thank you for travelling with Chalo Omkareshwar!\nBooking: ${b.bookingId}\nRoute: ${b.pickup} -> ${b.destination}\nTotal fare: Rs ${b.totalAmount}\nPayment: ${riderPayLine(b)}\nDriver: ${b.driverName || ""}`
  }
};

/** The driver moves the ride forward: arrived, started, completed. */
export async function updateRideStatus(req, res) {
  const next = String(req.body?.status || "");
  const allowedFrom = DRIVER_STATUS_FLOW[next];
  if (!allowedFrom) {
    return res.status(400).json({ message: "Invalid ride status." });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const booking = await Booking.findOne({ _id: req.params.id, driver: req.driver._id }).populate("user", "name phone email");
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (!allowedFrom.includes(booking.status)) {
    return res.status(409).json({ message: `This ride is ${booking.status.replace(/_/g, " ")}, so it cannot move to ${next.replace(/_/g, " ")}.` });
  }

  booking.status = next;
  if (next === "ride_completed") {
    booking.shareLocation = false;
  }
  await booking.save();

  const copy = STATUS_MESSAGES[next];
  await Notification.create({
    audience: "user",
    type: "booking_status_changed",
    title: copy.title,
    message: copy.text(booking),
    booking: booking._id,
    user: booking.user._id,
    driver: req.driver._id
  });

  await notifyAll([
    {
      audience: "user",
      event: "booking_status_changed",
      bookingId: booking.bookingId,
      phone: booking.customerPhone || booking.user?.phone || "",
      email: booking.user?.email,
      subject: `${copy.title} - ${booking.bookingId}`,
      cta: buildTrackingCta(),
      body: copy.email(booking)
    }
  ]);

  res.json({ booking });
}

/** Driver confirms the fare was collected (cash in hand, or the QR payment arrived). */
export async function collectRidePayment(req, res) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const booking = await Booking.findOne({ _id: req.params.id, driver: req.driver._id }).populate("user", "name phone email");
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (!["ride_completed", "payment_settled"].includes(booking.status)) {
    return res.status(409).json({ message: "Complete the ride before collecting payment." });
  }
  if (booking.paymentStatus === "paid") {
    return res.status(409).json({ message: "This ride is already marked as paid." });
  }

  await settleBookingPayment(booking, { reference: req.body?.reference });
  res.json({ booking });
}

/** Position of the driver's phone, so the rider can watch the cab come to them. */
export async function updateDriverLocation(req, res) {
  const lat = Number(req.body?.lat);
  const lng = Number(req.body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return res.status(400).json({ message: "Valid lat and lng values are required." });
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const booking = await Booking.findOne({ _id: req.params.id, driver: req.driver._id });
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (!["driver_assigned", "driver_reached", "ride_started"].includes(booking.status)) {
    return res.status(409).json({ message: "This ride is not active." });
  }

  const accuracy = Number(req.body?.accuracy);
  booking.driverLocation = { lat, lng, accuracy: Number.isFinite(accuracy) ? accuracy : null, updatedAt: new Date() };
  await booking.save();

  res.json({ driverLocation: booking.driverLocation });
}

function readPoint(input) {
  const lat = Number(input?.lat);
  const lng = Number(input?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const accuracy = Number(input?.accuracy);
  return { lat, lng, accuracy: Number.isFinite(accuracy) ? accuracy : null };
}

/**
 * Go online / offline. A driver only receives ride requests while online, and
 * going online needs a current position so the nearest driver can be chosen.
 */
export async function setPresence(req, res) {
  const online = Boolean(req.body?.online);

  if (online) {
    if (!["approved", "active"].includes(req.driver.status)) {
      return res.status(403).json({ message: "Your account must be approved before you can go online." });
    }
    const point = readPoint(req.body?.location);
    if (!point) {
      return res.status(400).json({ message: "Allow location access so we can send you nearby rides." });
    }
    req.driver.location = { ...point, updatedAt: new Date() };
  }

  req.driver.isOnline = online;
  await req.driver.save();

  const { maxKm } = dispatchConfig();
  res.json({
    isOnline: req.driver.isOnline,
    location: req.driver.location,
    message: online ? `You are online. You will get ride requests within ${maxKm} km of you.` : "You are offline. You will not get new ride requests."
  });
}

/** Heartbeat from the driver's phone while online; also keeps the rider's map pin for an active ride current. */
export async function updatePresenceLocation(req, res) {
  const point = readPoint(req.body);
  if (!point) {
    return res.status(400).json({ message: "Valid lat and lng values are required." });
  }

  const now = new Date();
  await Driver.updateOne({ _id: req.driver._id }, { $set: { location: { ...point, updatedAt: now } } });
  await Booking.updateMany(
    { driver: req.driver._id, status: { $in: ["driver_assigned", "driver_reached", "ride_started"] } },
    { $set: { driverLocation: { ...point, updatedAt: now } } }
  );

  res.json({ ok: true, isOnline: req.driver.isOnline });
}
