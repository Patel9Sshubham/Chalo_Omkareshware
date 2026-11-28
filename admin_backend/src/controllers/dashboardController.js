import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Listing from "../models/Listing.js";
import Driver from "../models/Driver.js";
import Payment from "../models/Payment.js";
import Notification from "../models/Notification.js";
import SupportTicket from "../models/SupportTicket.js";
import Review from "../models/Review.js";
import TableBooking from "../models/TableBooking.js";
import MessageLog from "../models/MessageLog.js";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import {
  buildBookingTracking,
  buildTrackingCta,
  describeDriverForRider,
  getAdminEmail,
  getAdminWhatsAppNumber
} from "../utils/messaging.js";
import { getChannelStatus, notify, notifyAll } from "../utils/notify.js";
import { getReplyToAddress, verifyEmailConnection } from "../utils/channels/email.js";
import { settleBookingPayment, settleTableBookingPayment } from "../utils/settlement.js";

export async function summary(req, res) {
  const [
    users,
    bookings,
    listings,
    drivers,
    payments,
    pendingDriverApprovals,
    activeDrivers,
    hotelCount,
    restaurantCount,
    templeCount,
    pendingBookings,
    reviewCount,
    pendingReviews,
    paidPayments,
    openTickets
  ] =
    await Promise.all([
      User.countDocuments({ role: "user" }),
      Booking.countDocuments(),
      Listing.countDocuments(),
      Driver.countDocuments(),
      Payment.countDocuments(),
      Driver.countDocuments({ status: "pending" }),
      Driver.countDocuments({ status: "active" }),
      Listing.countDocuments({ type: "hotel" }),
      Listing.countDocuments({ type: "restaurant" }),
      Listing.countDocuments({ type: "temple" }),
      Booking.countDocuments({ status: "pending" }),
      Review.countDocuments(),
      Review.countDocuments({ status: "pending" }),
      Payment.aggregate([{ $match: { status: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]),
      SupportTicket.countDocuments({ status: { $in: ["open", "in_progress"] } })
    ]);

  const [tableBookings, pendingTableBookings] = await Promise.all([
    TableBooking.countDocuments(),
    TableBooking.countDocuments({ status: "pending" })
  ]);

  const monthlyRevenue = await Payment.aggregate([
    { $match: { status: "paid", createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } } },
    { $group: { _id: null, total: { $sum: "$amount" } } }
  ]);

  res.json({
    stats: {
      users,
      bookings,
      listings,
      drivers,
      payments,
      pendingApprovals: pendingDriverApprovals,
      activeDrivers,
      hotels: hotelCount,
      restaurants: restaurantCount,
      temples: templeCount,
      reviews: reviewCount,
      pendingReviews,
      pendingBookings,
      tableBookings,
      pendingTableBookings,
      dailyRevenue: 0,
      monthlyRevenue: monthlyRevenue[0]?.total || 0,
      totalRevenue: paidPayments[0]?.total || 0,
      openTickets
    }
  });
}

export async function getUsers(req, res) {
  const users = await User.find({ role: "user" }).sort({ createdAt: -1 }).select("-password");
  res.json({ users });
}

export async function getDrivers(req, res) {
  const drivers = await Driver.find().sort({ createdAt: -1 });
  res.json({ drivers });
}

export async function getBookings(req, res) {
  const bookings = await Booking.find()
    .populate("user", "name email phone role")
    .populate("driver", "name mobile vehicleType vehicleNumber status rating")
    .sort({ createdAt: -1 });
  res.json({ bookings });
}

export async function updateBookingStatus(req, res) {
  const { status, driverId, driverName, driverContact, driverVehicleNumber } = req.body;
  const statusMap = {
    accepted: "driver_assigned",
    completed: "ride_completed",
    pending: "pending",
    driver_assigned: "driver_assigned",
    driver_reached: "driver_reached",
    ride_started: "ride_started",
    ride_completed: "ride_completed",
    payment_settled: "payment_settled",
    cancelled: "cancelled"
  };
  const normalizedStatus = statusMap[status];

  if (!normalizedStatus) {
    return res.status(400).json({ message: "Invalid booking status." });
  }

  const booking = await Booking.findById(req.params.id).populate("user", "name email phone role");
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  booking.status = normalizedStatus;
  if (normalizedStatus === "ride_completed") booking.shareLocation = false;
  if (driverId) booking.driver = driverId;
  if (driverName) booking.driverName = driverName;
  if (driverContact) booking.driverContact = driverContact;
  if (driverVehicleNumber) booking.driverVehicleNumber = driverVehicleNumber;
  await booking.save();

  // "Payment settled" means the money is in: record it once, with earnings and receipt.
  if (normalizedStatus === "payment_settled") {
    await settleBookingPayment(booking);
  }

  const tracking = buildBookingTracking(booking);

  await Notification.create({
    audience: "user",
    type: "booking_status_changed",
    title: "Booking Update",
    message: `Your booking ${booking.bookingId} is now ${normalizedStatus.replace(/_/g, " ")}.`,
    booking: booking._id,
    user: booking.user._id
  });

  const driverStatuses = ["driver_assigned", "driver_reached", "ride_started", "ride_completed"];
  const riderStatuses = [...driverStatuses, "payment_settled"];
  const liveLocationLink = tracking.liveLocationLink || tracking.pickupPinLink;

  await notifyAll([
    booking.driverContact &&
      driverStatuses.includes(normalizedStatus) && {
        audience: "driver",
        event: "booking_status_changed",
        bookingId: booking.bookingId,
        phone: booking.driverContact,
        subject: `Ride update - ${booking.bookingId}`,
        body:
          `Ride update for ${booking.bookingId}\n` +
          `Status: ${tracking.statusLabel}\n` +
          `Pickup: ${booking.pickup}\n` +
          `Destination: ${booking.destination}\n` +
          (liveLocationLink ? `Customer location: ${liveLocationLink}\n` : "") +
          `Route: ${tracking.routeLink}`
      },
    riderStatuses.includes(normalizedStatus) && {
      audience: "user",
      event: "booking_status_changed",
      bookingId: booking.bookingId,
      phone: booking.user?.phone,
      email: booking.user?.email,
      subject: `Your ride is ${tracking.statusLabel} - ${booking.bookingId}`,
      cta: buildTrackingCta(),
      smsBody:
        `Booking ${booking.bookingId} is now ${tracking.statusLabel}. ` +
        `Driver ${booking.driverName || "assigned"} ${booking.driverContact || ""} ${booking.driverVehicleNumber || ""}`.trim(),
      body:
        `Your booking ${booking.bookingId} is now ${tracking.statusLabel}.\n` +
        `${describeDriverForRider(booking)}\n` +
        `Pickup: ${booking.pickup}\n` +
        `Destination: ${booking.destination}\n` +
        `Route map: ${tracking.routeLink}`
    }
  ]);

  res.json({ booking });
}

const RESETTABLE_PAYMENT_STATUSES = ["pending", "failed"];

/** Admin confirms a ride payment arrived (cash, or a QR payment checked in the UPI app). */
export async function updateBookingPayment(req, res) {
  const booking = await Booking.findById(req.params.id).populate("user", "name email phone role");
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const action = String(req.body?.action || "received");
  if (action === "received") {
    if (booking.status === "cancelled") {
      return res.status(409).json({ message: "This booking is cancelled." });
    }
    await settleBookingPayment(booking, { reference: req.body?.reference });
  } else if (RESETTABLE_PAYMENT_STATUSES.includes(action)) {
    if (booking.paymentStatus === "paid") {
      return res.status(409).json({ message: "A received payment cannot be reverted here." });
    }
    booking.paymentStatus = action;
    await booking.save();
    await Payment.findOneAndUpdate({ bookingId: booking.bookingId }, { status: action });
  } else {
    return res.status(400).json({ message: "Invalid payment action." });
  }

  res.json({ booking });
}

export async function updateTableBookingPayment(req, res) {
  const booking = await TableBooking.findById(req.params.id);
  if (!booking) {
    return res.status(404).json({ message: "Table booking not found." });
  }
  if (booking.status === "cancelled") {
    return res.status(409).json({ message: "This booking is cancelled." });
  }

  await settleTableBookingPayment(booking, { reference: req.body?.reference });
  res.json({ booking });
}

export async function getNotifications(req, res) {
  const notifications = await Notification.find({ audience: "admin" }).sort({ createdAt: -1 }).limit(50);
  res.json({ notifications });
}

export async function getSupportTickets(req, res) {
  const tickets = await SupportTicket.find().populate("user", "name email phone").sort({ createdAt: -1 });
  res.json({ tickets });
}

export async function updateSupportTicket(req, res) {
  const { status, adminNote = "" } = req.body;
  const allowed = ["open", "in_progress", "resolved", "closed"];
  if (status && !allowed.includes(status)) {
    return res.status(400).json({ message: "Invalid ticket status." });
  }

  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    return res.status(404).json({ message: "Ticket not found." });
  }

  if (status) ticket.status = status;
  if (adminNote) {
    ticket.adminNote = adminNote;
    ticket.notesHistory.push({
      note: adminNote,
      status: status || ticket.status
    });
  } else if (status) {
    ticket.notesHistory.push({
      note: `Status changed to ${status.replace(/_/g, " ")}`,
      status
    });
  }
  await ticket.save();
  res.json({ ticket });
}

export async function getPayments(req, res) {
  const payments = await Payment.find().populate("booking", "bookingId pickup destination totalAmount status").sort({ createdAt: -1 });
  res.json({ payments });
}

export async function getTableBookings(req, res) {
  const tableBookings = await TableBooking.find()
    .populate("user", "name email phone")
    .sort({ createdAt: -1 });
  res.json({ tableBookings });
}

const TABLE_BOOKING_STATUSES = ["pending", "confirmed", "seated", "completed", "cancelled"];

export async function updateTableBookingStatus(req, res) {
  const { status } = req.body;

  if (!TABLE_BOOKING_STATUSES.includes(status)) {
    return res.status(400).json({ message: "Invalid table booking status." });
  }

  const booking = await TableBooking.findById(req.params.id);
  if (!booking) {
    return res.status(404).json({ message: "Table booking not found." });
  }

  booking.status = status;
  await booking.save();

  await Notification.create({
    audience: "user",
    type: "table_booking_status_changed",
    title: "Table Booking Update",
    message: `Your table booking ${booking.bookingId} at ${booking.restaurantName} is now ${status}.`,
    user: booking.user
  });

  const guest = await User.findById(booking.user).select("email").lean();

  await notify({
    audience: "user",
    event: "table_booking_status_changed",
    bookingId: booking.bookingId,
    phone: booking.guestPhone,
    email: guest?.email,
    subject: `Table booking ${status} - ${booking.bookingId}`,
    body:
      `Your table booking ${booking.bookingId} at ${booking.restaurantName} is now ${status}.\n` +
      `When: ${booking.guests} guest(s) on ${booking.bookingDate} at ${booking.bookingTime}.`
  });

  res.json({ booking });
}

/**
 * Read-only view of every WhatsApp message the platform tried to send. Messages
 * recorded as "simulated" are the ones that had no provider credentials, which
 * makes the notification flow reviewable before Twilio is connected.
 */
export async function getMessageLog(req, res) {
  const messages = await MessageLog.find().sort({ createdAt: -1 }).limit(100);

  const counts = await MessageLog.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }]);
  const summary = counts.reduce((acc, item) => ({ ...acc, [item._id]: item.n }), {});

  res.json({ messages, summary });
}

export async function updateDriverStatus(req, res) {
  const { status } = req.body;
  const reason = String(req.body?.reason || "").trim().slice(0, 400);
  const allowed = ["pending", "under_review", "approved", "rejected", "active"];
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: "Invalid driver status." });
  }
  if (status === "rejected" && !reason) {
    return res.status(400).json({ message: "Write a short reason so the driver knows what to fix." });
  }

  const driver = await Driver.findByIdAndUpdate(
    req.params.id,
    { status, rejectionReason: status === "rejected" ? reason : "" },
    { new: true }
  ).select("+password");
  if (!driver) {
    return res.status(404).json({ message: "Driver not found." });
  }

  await Notification.create({
    audience: "driver",
    type: "driver_status_changed",
    title: "Driver Verification Update",
    message: `Your application is now ${status.replace(/_/g, " ")}.`,
    driver: driver._id
  });

  const approved = ["approved", "active"].includes(status);
  const canSignIn = approved && Boolean(driver.password);

  await notify({
    audience: "driver",
    event: "driver_status_changed",
    phone: driver.mobile,
    email: driver.email,
    subject: `Driver account ${status.replace(/_/g, " ")}`,
    body:
      `Hi ${driver.name}, your Chalo Omkareshwar driver account is now ${status.replace(/_/g, " ")}.\n` +
      (status === "rejected" ? `Reason: ${reason}\nYou can fix this and apply again, or reply to this email with questions.\n` : "") +
      (canSignIn
        ? `Sign in at the driver login with your mobile number ${driver.mobile} and your password.`
        : approved
          ? `Ask the admin to send you a login password before signing in.`
          : `We will notify you as soon as the review is complete.`)
  });

  res.json({ driver: { ...driver.toObject(), password: undefined } });
}

function generateTemporaryPassword() {
  // Ambiguous characters are left out so the password survives being read off a
  // phone screen and typed back in.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(12);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

/**
 * Issues a fresh login password for a driver and delivers it over every
 * configured channel. Used both for drivers who registered before passwords
 * existed and for ordinary "I forgot my password" requests.
 */
export async function sendDriverPassword(req, res) {
  const driver = await Driver.findById(req.params.id);
  if (!driver) {
    return res.status(404).json({ message: "Driver not found." });
  }

  if (!driver.mobile && !driver.email) {
    return res.status(400).json({ message: "This driver has no mobile number or email to send a password to." });
  }

  const password = generateTemporaryPassword();
  driver.password = await bcrypt.hash(password, 10);
  driver.passwordUpdatedAt = new Date();
  await driver.save();

  const results = await notify({
    audience: "driver",
    event: "driver_password_issued",
    phone: driver.mobile,
    email: driver.email,
    subject: "Your Chalo Omkareshwar driver password",
    body:
      `Hi ${driver.name}, here are your driver login details for Chalo Omkareshwar.\n\n` +
      `Mobile: ${driver.mobile}\n` +
      `Password: ${password}\n\n` +
      `Sign in at the driver login page and change this password from your dashboard.`
  });

  const delivered = results.filter((result) => result.status === "sent").map((result) => result.channel);
  const simulated = results.filter((result) => result.status === "simulated").map((result) => result.channel);

  res.json({
    success: true,
    delivered,
    simulated,
    // Returned only when nothing could actually be delivered, so the admin can
    // still pass the password on by hand while providers are unconfigured.
    password: delivered.length ? undefined : password,
    message: delivered.length
      ? `Password sent to the driver over: ${delivered.join(", ")}.`
      : `No channel is configured yet, so nothing was delivered. Share this password with the driver manually.`
  });
}

/** The admin types a new password for a driver (for example one the driver chose over the phone). */
export async function setDriverPassword(req, res) {
  const password = String(req.body?.password || "");
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be 8 to 128 characters long." });
  }
  const driver = await Driver.findById(req.params.id);
  if (!driver) return res.status(404).json({ message: "Driver not found." });

  driver.password = await bcrypt.hash(password, 10);
  driver.passwordUpdatedAt = new Date();
  await driver.save();

  // The new password is never emailed; the admin passes it on. The driver is only told it changed.
  await notify({
    audience: "driver",
    event: "driver_password_changed",
    email: driver.email,
    subject: "Your driver password was changed",
    body: `Hi ${driver.name}, your Chalo Omkareshwar driver password was changed by the admin. Ask the admin for the new password, then change it from your dashboard profile.`
  });

  res.json({ success: true, message: `Password changed for ${driver.name}. Share the new password with them yourself.` });
}

export async function getChannels(_req, res) {
  res.json({
    channels: getChannelStatus(),
    adminContacts: {
      whatsapp: getAdminWhatsAppNumber() || null,
      email: getAdminEmail() || null
    }
  });
}

/**
 * "Send test email" button in the admin Message Outbox. Checks the SMTP login
 * first so a wrong password is reported in plain words, then sends a real email.
 */
export async function sendTestEmail(req, res) {
  const to = String(req.body?.to || "").trim();
  if (!/^\S+@\S+\.\S+$/.test(to)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }

  const connection = await verifyEmailConnection();
  if (!connection.ok) {
    return res.status(400).json({
      message: `Email is not ready: ${connection.reason}`,
      configured: false
    });
  }

  const [result] = await notify({
    audience: "admin",
    event: "test_email",
    email: to,
    subject: "Chalo Omkareshwar test email",
    body:
      "This is a test email from the Chalo Omkareshwar admin panel.\n" +
      "If you can read this, ride and booking emails will reach you.\n" +
      `Reply-to: ${getReplyToAddress() || "not set"}\n` +
      "Try replying to this message: the reply goes to the address above."
  });

  if (!result || result.status !== "sent") {
    return res.status(502).json({ message: `Email could not be sent: ${result?.reason || result?.status || "unknown error"}`, result });
  }

  res.json({ success: true, message: `Test email sent to ${to}.`, replyTo: getReplyToAddress() });
}
