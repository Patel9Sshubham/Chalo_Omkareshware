import bcrypt from "bcryptjs";
import Driver from "../models/Driver.js";
import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";
import jwt from "jsonwebtoken";
import {
  buildBookingTracking,
  buildCoordinatesLink,
  getAdminEmail,
  getAdminWhatsAppNumber,
  normalizePhoneNumber
} from "../utils/messaging.js";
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

  if (!mobile || !password) {
    return res.status(401).json({ message: "Mobile number and password are required." });
  }

  const normalizedMobile = String(mobile).trim();
  const digitsOnly = normalizePhoneNumber(normalizedMobile).replace(/^\+\d{2}/, "");

  // Numbers are stored in whatever form the driver typed, so match both.
  const driver = await Driver.findOne({
    $or: [{ mobile: normalizedMobile }, { mobile: digitsOnly }]
  }).select("+password");

  // One generic message for every failure so this cannot be used to discover
  // which mobile numbers are registered.
  const invalid = () => res.status(401).json({ message: "Invalid mobile number or password." });

  if (!driver) return invalid();

  if (!driver.password) {
    return res.status(403).json({
      message: "No login password is set for this account. Ask the admin to send you a login password.",
      needsPassword: true
    });
  }

  const matched = await bcrypt.compare(String(password), driver.password);
  if (!matched) return invalid();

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

  const booking = await Booking.findOne({ _id: req.params.id, driver: req.driver._id }).populate("user", "name phone email");
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  if (decision === "accept") {
    booking.status = "driver_assigned";
    booking.driverName = req.driver.name;
    booking.driverContact = req.driver.mobile;
    booking.driverVehicleNumber = req.driver.vehicleNumber;
  } else {
    booking.status = "pending";
    booking.driver = null;
    booking.driverName = "";
    booking.driverContact = "";
    booking.driverVehicleNumber = "";
  }

  await booking.save();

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
        subject: `Driver confirmed - ${booking.bookingId}`,
        smsBody:
          `Driver confirmed for ${booking.bookingId}: ${req.driver.name} (${req.driver.mobile}), ` +
          `${req.driver.vehicleType} ${req.driver.vehicleNumber}. Fare Rs ${booking.totalAmount}.`,
        body:
          `Your driver is confirmed for booking ${booking.bookingId}.\n` +
          `Driver: ${req.driver.name} (${req.driver.mobile})\n` +
          `Vehicle: ${req.driver.vehicleType} - ${req.driver.vehicleNumber}\n` +
          `Route: ${routeLine}\n` +
          `Fare: Rs ${booking.totalAmount} (${booking.paymentChoice === "online" ? "Paid online" : "Pay cash to driver"})\n` +
          `Track route: ${tracking.routeLink}`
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
        body: `Driver ${req.driver.name} rejected booking ${booking.bookingId} (${routeLine}). Please reassign.`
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
