import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import Driver from "../models/Driver.js";
import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { attemptsLeft, clearLoginFailures, lockedResponse, lockRemainingSeconds, recordLoginFailure } from "../middleware/security.js";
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
import { notify, notifyAll } from "../utils/notify.js";
import { getCommissionPercent, payoutFor, payoutLine, withPayout, round2 } from "../utils/commission.js";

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

  if (!/^[6-9]\d{9}$/.test(String(mobile).trim())) {
    return res.status(400).json({ message: "Mobile number must be 10 digits and start with 6, 7, 8 or 9." });
  }
  if (!/^\d{12}$/.test(String(aadharNumber).trim())) {
    return res.status(400).json({ message: "Aadhar number must be exactly 12 digits." });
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
    const left = attemptsLeft(lockKey);
    if (lockRemainingSeconds(lockKey)) return lockedResponse(res, lockRemainingSeconds(lockKey));
    return res.status(401).json({
      message: `Invalid mobile number or password. ${left} attempt${left === 1 ? "" : "s"} left before this account is locked.`,
      attemptsLeft: left
    });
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

const OTP_MINUTES = 10;
const OTP_MAX_TRIES = 5;
const hashOtp = (driverId, otp) => crypto.createHash("sha256").update(`${process.env.JWT_SECRET}|${driverId}|${otp}`).digest("hex");

/** A driver can be found by registered mobile number or email. */
async function findDriverByIdentifier(identifier, select = "") {
  const value = String(identifier || "").trim().slice(0, 120);
  if (!value) return null;
  if (value.includes("@")) return Driver.findOne({ email: value.toLowerCase() }).select(select);
  const digits = normalizePhoneNumber(value).replace(/^\+\d{2}/, "");
  return Driver.findOne({ $or: [{ mobile: value }, { mobile: digits }] }).select(select);
}

/** Step 1 of "forgot password": emails a 6-digit OTP to the address on the driver's account. */
export async function forgotDriverPassword(req, res) {
  // The same answer is given whether or not the account exists, so this cannot be used to find drivers.
  const generic = {
    success: true,
    message: `If that mobile number or email belongs to a driver account, a 6-digit OTP has been sent to its registered email. It is valid for ${OTP_MINUTES} minutes.`
  };
  const driver = await findDriverByIdentifier(req.body?.identifier, "+resetOtpHash +resetOtpSentAt");
  if (!driver) return res.json(generic);
  if (driver.resetOtpSentAt && Date.now() - driver.resetOtpSentAt.getTime() < 60 * 1000) return res.json(generic);

  const otp = String(crypto.randomInt(100000, 1000000));
  driver.resetOtpHash = hashOtp(driver._id, otp);
  driver.resetOtpExpires = new Date(Date.now() + OTP_MINUTES * 60 * 1000);
  driver.resetOtpAttempts = 0;
  driver.resetOtpSentAt = new Date();
  await driver.save();

  // Sent in the background: the answer must not wait for the mail provider (and must look the same for unknown accounts).
  notify({
    audience: "driver",
    event: "driver_password_otp",
    email: driver.email,
    subject: "Your Chalo Omkareshwar password reset OTP",
    body:
      `Hi ${driver.name},\n\nYour OTP to reset your driver password is ${otp}.\n` +
      `It is valid for ${OTP_MINUTES} minutes. If you did not ask for this, ignore this email: your password has not changed.\n\n` +
      `Never share this OTP with anyone.`,
    logBody: "Password reset OTP sent (code not stored)."
  }).catch((error) => console.error("OTP email failed:", error.message));

  res.json(generic);
}

/** Step 2: checks the OTP and sets the new password. Five wrong OTPs cancel it. */
export async function resetDriverPassword(req, res) {
  const { identifier, otp, newPassword } = req.body || {};
  if (!identifier || !otp || !newPassword) {
    return res.status(400).json({ message: "Enter the OTP and your new password." });
  }
  if (String(newPassword).length < MIN_PASSWORD_LENGTH || String(newPassword).length > 128) {
    return res.status(400).json({ message: `New password must be ${MIN_PASSWORD_LENGTH} to 128 characters.` });
  }

  const expired = () => res.status(400).json({ message: "That OTP has expired or was not requested. Ask for a new one." });
  const driver = await findDriverByIdentifier(identifier, "+resetOtpHash +resetOtpExpires +resetOtpAttempts +password");
  if (!driver || !driver.resetOtpHash || !driver.resetOtpExpires || driver.resetOtpExpires < new Date()) return expired();

  if ((driver.resetOtpAttempts || 0) >= OTP_MAX_TRIES) {
    driver.resetOtpHash = "";
    await driver.save();
    return res.status(400).json({ message: "Too many wrong OTP attempts. Ask for a new OTP." });
  }

  const given = Buffer.from(hashOtp(driver._id, String(otp).trim()));
  const stored = Buffer.from(driver.resetOtpHash);
  if (given.length !== stored.length || !crypto.timingSafeEqual(given, stored)) {
    driver.resetOtpAttempts = (driver.resetOtpAttempts || 0) + 1;
    const left = OTP_MAX_TRIES - driver.resetOtpAttempts;
    if (left <= 0) driver.resetOtpHash = "";
    await driver.save();
    return res.status(400).json({
      message: left > 0 ? `Wrong OTP. ${left} attempt${left === 1 ? "" : "s"} left.` : "Too many wrong OTP attempts. Ask for a new OTP."
    });
  }

  driver.password = await bcrypt.hash(String(newPassword), 10);
  driver.passwordUpdatedAt = new Date();
  driver.resetOtpHash = "";
  driver.resetOtpExpires = null;
  driver.resetOtpAttempts = 0;
  await driver.save();

  // A reset also lifts any "too many wrong passwords" lock on this account.
  clearLoginFailures(`driver:${driver.mobile}`);
  clearLoginFailures(`driver:${normalizePhoneNumber(driver.mobile).replace(/^\+\d{2}/, "")}`);

  await notify({
    audience: "driver",
    event: "driver_password_changed",
    email: driver.email,
    subject: "Your driver password was changed",
    body: `Hi ${driver.name}, your Chalo Omkareshwar driver password was just reset with an OTP.\nIf this was not you, contact the admin immediately.`
  });

  res.json({ success: true, message: "Password updated. You can sign in with your new password." });
}

/** The driver edits their own contact details. Vehicle, licence and Aadhar changes go through the admin. */
export async function updateDriverProfile(req, res) {
  const { name, email, address, experienceYears } = req.body || {};
  const driver = await Driver.findById(req.driver._id);
  if (!driver) return res.status(404).json({ message: "Driver not found." });

  if (name !== undefined) {
    const value = String(name).trim();
    if (value.length < 3 || value.length > 60 || /[^A-Za-z\u0900-\u097F .'-]/.test(value)) {
      return res.status(400).json({ message: "Enter your full name using letters only." });
    }
    driver.name = value;
  }
  if (email !== undefined) {
    const value = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) return res.status(400).json({ message: "Enter a valid email address." });
    const taken = await Driver.findOne({ email: value, _id: { $ne: driver._id } }).select("_id");
    if (taken) return res.status(409).json({ message: "Another driver already uses that email." });
    driver.email = value;
  }
  if (address !== undefined) {
    const value = String(address).trim();
    if (value.length < 3 || value.length > 200) return res.status(400).json({ message: "Enter your town or area." });
    driver.address = value;
  }
  if (experienceYears !== undefined) {
    const value = Number(experienceYears);
    if (!Number.isInteger(value) || value < 0 || value > 60) return res.status(400).json({ message: "Experience must be a whole number from 0 to 60." });
    driver.experienceYears = value;
  }

  await driver.save();
  res.json({ success: true, message: "Profile updated.", driver: publicDriver(driver), profile: { address: driver.address, experienceYears: driver.experienceYears } });
}

export async function getDriverDashboard(req, res) {
  const driver = req.driver;
  const bookings = await Booking.find({ driver: driver._id })
    .populate("user", "name phone email")
    .sort({ createdAt: -1 });

  const activeBookings = bookings.filter((booking) => ["pending", "driver_assigned", "driver_reached", "ride_started"].includes(booking.status));
  const completedBookings = bookings.filter((booking) => booking.status === "ride_completed" || booking.status === "payment_settled");

  const percent = await getCommissionPercent();
  const net = (booking) => payoutFor(booking, percent).driverEarning;
  const now = Date.now();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const since = (days) => now - days * 24 * 60 * 60 * 1000;
  const live = bookings.filter((booking) => booking.status !== "cancelled");
  // Earnings count from the moment a ride was paid, not from when it was booked.
  const paid = bookings.filter((booking) => booking.paymentStatus === "paid" && booking.paidAt);
  const earnedSince = (time) => round2(paid.filter((booking) => new Date(booking.paidAt).getTime() >= time).reduce((sum, booking) => sum + net(booking), 0));
  const stats = {
    commissionPercent: percent,
    todaysRides: live.filter((booking) => new Date(booking.createdAt) >= startOfToday).length,
    past7DaysRides: live.filter((booking) => new Date(booking.createdAt).getTime() >= since(7)).length,
    todaysEarnings: earnedSince(startOfToday.getTime()),
    weeklyEarnings: earnedSince(since(7)),
    monthlyEarnings: earnedSince(since(30)),
    totalEarnings: driver.earnings || 0,
    activeRequests: activeBookings.length,
    completedRides: completedBookings.length,
    avgRating: driver.rating || 0
  };

  res.json({ driver, bookings: bookings.map((booking) => withPayout(booking, percent)), stats });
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
    const lastKnown = req.driver.location?.lat != null && req.driver.location.updatedAt && Date.now() - new Date(req.driver.location.updatedAt).getTime() < dispatchConfig().freshMinutes * 60 * 1000 ? req.driver.location : null;
    if (point) booking.driverLocation = { ...point, updatedAt: new Date() };
    else if (lastKnown) booking.driverLocation = { lat: lastKnown.lat, lng: lastKnown.lng, accuracy: lastKnown.accuracy ?? null, updatedAt: lastKnown.updatedAt };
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

  const driverPercent = await getCommissionPercent();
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
          `Your earning: ${payoutLine(booking, driverPercent)}\n` +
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
  const percent = await getCommissionPercent();
  res.json({ bookings: bookings.map((booking) => withPayout(booking, percent)) });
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

  const booking = await Booking.findOne({ _id: req.params.id, driver: req.driver._id })
    .select("+startPin")
    .populate("user", "name phone email");
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  // The ride only starts when the driver types the 4-digit PIN the rider shows them.
  if (next === "ride_started" && allowedFrom.includes(booking.status)) {
    const MAX_ATTEMPTS = 5;
    if ((booking.pinAttempts || 0) >= MAX_ATTEMPTS) {
      return res.status(423).json({ message: "Too many wrong PIN attempts. Ask the rider to cancel and book again, or contact support." });
    }
    const entered = String(req.body?.pin || "").trim();
    if (!booking.startPin || entered !== booking.startPin) {
      booking.pinAttempts = (booking.pinAttempts || 0) + 1;
      await booking.save();
      const left = MAX_ATTEMPTS - booking.pinAttempts;
      return res.status(400).json({ message: left > 0 ? `Wrong PIN. Ask the rider for the 4-digit PIN on their screen. ${left} attempt(s) left.` : "Too many wrong PIN attempts." });
    }
    booking.tripStartedAt = new Date();
  }

  if (!allowedFrom.includes(booking.status)) {
    return res.status(409).json({ message: `This ride is ${booking.status.replace(/_/g, " ")}, so it cannot move to ${next.replace(/_/g, " ")}.` });
  }

  booking.status = next;
  if (next === "ride_completed") {
    booking.shareLocation = false;
    booking.tripCompletedAt = new Date();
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
