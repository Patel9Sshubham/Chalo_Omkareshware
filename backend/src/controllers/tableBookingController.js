import Listing from "../models/Listing.js";
import TableBooking from "../models/TableBooking.js";
import Notification from "../models/Notification.js";
import { getAdminEmail, getAdminWhatsAppNumber } from "../utils/messaging.js";
import { notifyAll } from "../utils/notify.js";
import { resolvePaymentPlan } from "../utils/paymentMode.js";

async function nextTableBookingId() {
  const year = new Date().getFullYear();
  const latest = await TableBooking.findOne({ bookingId: new RegExp(`^RB-${year}-`) })
    .sort({ bookingId: -1 })
    .select("bookingId")
    .lean();

  const lastSerial = latest ? Number(String(latest.bookingId).split("-").pop()) : 0;
  const serial = Number.isFinite(lastSerial) ? lastSerial + 1 : 1;
  return `RB-${year}-${String(serial).padStart(6, "0")}`;
}

/** Shows the customer what a table will cost before they commit. */
export async function quoteTableBooking(req, res) {
  const { slug } = req.params;
  const guests = Math.max(1, Math.min(40, Number(req.query.guests) || 2));

  const listing = await Listing.findOne({ slug, type: "restaurant" }).lean();
  if (!listing) {
    return res.status(404).json({ message: "Restaurant not found." });
  }

  const perGuestAmount = Number(listing.price) || 0;

  res.json({
    restaurant: {
      name: listing.name,
      slug: listing.slug,
      averageCost: listing.averageCost || "",
      openingTime: listing.openingTime || "",
      closingTime: listing.closingTime || ""
    },
    guests,
    perGuestAmount,
    totalAmount: perGuestAmount * guests,
    isEstimate: true
  });
}

export async function createTableBooking(req, res) {
  const { slug } = req.params;
  const {
    guestName,
    guestPhone,
    bookingDate,
    bookingTime,
    guests,
    notes = "",
    paymentMethod = "cash"
  } = req.body;

  const guestCount = Number(guests);

  if (!guestName || !guestPhone || !bookingDate || !bookingTime || !guestCount) {
    return res
      .status(400)
      .json({ message: "Name, phone, date, time and number of guests are required." });
  }

  if (!Number.isFinite(guestCount) || guestCount < 1 || guestCount > 40) {
    return res.status(400).json({ message: "Number of guests must be between 1 and 40." });
  }

  const listing = await Listing.findOne({ slug, type: "restaurant" });
  if (!listing) {
    return res.status(404).json({ message: "Restaurant not found." });
  }

  const plan = await resolvePaymentPlan(paymentMethod, { kind: "table" });
  if (plan.unavailable) {
    return res.status(400).json({ message: plan.message, comingSoon: Boolean(plan.comingSoon) });
  }

  const perGuestAmount = Number(listing.price) || 0;
  const totalAmount = perGuestAmount * guestCount;
  const bookingId = await nextTableBookingId();

  const booking = await TableBooking.create({
    bookingId,
    user: req.user._id,
    listing: listing._id,
    restaurantName: listing.name,
    restaurantSlug: listing.slug || "",
    restaurantContact: listing.whatsappNumber || listing.contactNumber || listing.contact || "",
    guestName,
    guestPhone,
    bookingDate,
    bookingTime,
    guests: guestCount,
    notes,
    perGuestAmount,
    totalAmount,
    paymentChoice: plan.choice,
    paymentMethod: plan.storedMethod,
    paymentStatus: plan.paymentStatus,
    status: "pending"
  });

  const paymentLine =
    plan.choice === "cash"
      ? "Payment: cash at the restaurant"
      : plan.choice === "qr"
        ? "Payment: QR / UPI (rider will report the transaction number)"
        : "Payment: online";

  const summary =
    `${booking.guests} guest(s) on ${booking.bookingDate} at ${booking.bookingTime}`;

  await Notification.create({
    audience: "admin",
    type: "new_table_booking",
    title: "New Table Booking",
    message: `${booking.bookingId}: ${booking.restaurantName} - ${summary}.`,
    user: req.user._id
  });

  await Notification.create({
    audience: "user",
    type: "table_booking_created",
    title: "Table Requested",
    message: `Your table request ${booking.bookingId} at ${booking.restaurantName} is placed.`,
    user: req.user._id
  });

  await notifyAll([
    {
      audience: "admin",
      event: "table_booking_created",
      bookingId: booking.bookingId,
      phone: getAdminWhatsAppNumber(),
      email: getAdminEmail(),
      subject: `New table booking - ${booking.bookingId}`,
      smsBody: `New table ${booking.bookingId} at ${booking.restaurantName}: ${summary}. Guest ${booking.guestName} ${booking.guestPhone}.`,
      body:
        `NEW TABLE BOOKING\n` +
        `Booking ID: ${booking.bookingId}\n` +
        `Restaurant: ${booking.restaurantName}\n` +
        `When: ${summary}\n` +
        `Guest: ${booking.guestName} (${booking.guestPhone})\n` +
        (totalAmount ? `Estimated total: Rs ${totalAmount}\n` : "") +
        `${paymentLine}` +
        (booking.notes ? `\nNotes: ${booking.notes}` : "")
    },
    {
      audience: "user",
      event: "table_booking_created",
      bookingId: booking.bookingId,
      phone: booking.guestPhone,
      email: req.user.email,
      subject: `Table request placed - ${booking.bookingId}`,
      smsBody: `Table ${booking.bookingId} at ${booking.restaurantName}: ${summary}. ${paymentLine}. We will confirm shortly.`,
      body:
        `Your table request at ${booking.restaurantName} is placed.\n` +
        `Booking ID: ${booking.bookingId}\n` +
        `When: ${summary}\n` +
        (totalAmount ? `Estimated total: Rs ${totalAmount}\n` : "") +
        `${paymentLine}\n` +
        `We will confirm your table shortly.`
    },
    booking.restaurantContact && {
      audience: "restaurant",
      event: "table_booking_created",
      bookingId: booking.bookingId,
      phone: booking.restaurantContact,
      email: listing.email || "",
      subject: `New table booking - ${booking.bookingId}`,
      body:
        `New table booking via Chalo Omkareshwar\n` +
        `Booking ID: ${booking.bookingId}\n` +
        `When: ${summary}\n` +
        `Guest: ${booking.guestName} (${booking.guestPhone})\n` +
        `${paymentLine}` +
        (booking.notes ? `\nNotes: ${booking.notes}` : "")
    }
  ]);

  res.status(201).json({
    booking,
    payment: {
      choice: plan.choice,
      requiresCheckout: plan.requiresCheckout,
      note: plan.note,
      amount: booking.totalAmount,
      qr: plan.qr || null
    }
  });
}

export async function getMyTableBookings(req, res) {
  const bookings = await TableBooking.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ bookings });
}

export async function cancelTableBooking(req, res) {
  const booking = await TableBooking.findOne({ bookingId: req.params.bookingId, user: req.user._id });

  if (!booking) {
    return res.status(404).json({ message: "Table booking not found." });
  }

  if (booking.status === "cancelled") {
    return res.status(409).json({ message: "This table booking is already cancelled." });
  }

  if (["seated", "completed"].includes(booking.status)) {
    return res.status(409).json({ message: "This table booking can no longer be cancelled." });
  }

  booking.status = "cancelled";
  booking.cancellationReason = String(req.body?.reason || "Cancelled by guest");
  await booking.save();

  await notifyAll([
    {
      audience: "admin",
      event: "table_booking_cancelled",
      bookingId: booking.bookingId,
      phone: getAdminWhatsAppNumber(),
      email: getAdminEmail(),
      subject: `Table booking cancelled - ${booking.bookingId}`,
      body: `Table booking ${booking.bookingId} at ${booking.restaurantName} was cancelled by the guest.`
    },
    booking.restaurantContact && {
      audience: "restaurant",
      event: "table_booking_cancelled",
      bookingId: booking.bookingId,
      phone: booking.restaurantContact,
      subject: `Table booking cancelled - ${booking.bookingId}`,
      body: `Table booking ${booking.bookingId} on ${booking.bookingDate} at ${booking.bookingTime} was cancelled.`
    },
    {
      audience: "user",
      event: "table_booking_cancelled",
      bookingId: booking.bookingId,
      phone: booking.guestPhone,
      email: req.user.email,
      subject: `Table booking cancelled - ${booking.bookingId}`,
      body: `Your table booking ${booking.bookingId} at ${booking.restaurantName} is cancelled.`
    }
  ]);

  res.json({ booking });
}

/** The guest types the UTR / transaction number after paying through the QR code. */
export async function reportTablePayment(req, res) {
  const reference = String(req.body?.reference || "").trim();
  if (reference.length < 6) {
    return res.status(400).json({ message: "Enter the transaction / UTR number from your UPI app (at least 6 characters)." });
  }

  const booking = await TableBooking.findOne({ bookingId: req.params.bookingId, user: req.user._id });
  if (!booking) {
    return res.status(404).json({ message: "Table booking not found." });
  }
  if (booking.paymentStatus === "paid") {
    return res.status(409).json({ message: "This booking is already paid." });
  }
  if (booking.status === "cancelled") {
    return res.status(409).json({ message: "This booking is cancelled." });
  }

  booking.paymentChoice = "qr";
  booking.paymentMethod = "qr";
  booking.paymentReference = reference.slice(0, 80);
  booking.paymentReportedAt = new Date();
  await booking.save();

  await Notification.create({
    audience: "admin",
    type: "payment_reported",
    title: "QR payment reported",
    message: `${booking.guestName} reported a QR payment of Rs ${booking.totalAmount} for ${booking.bookingId} (ref ${booking.paymentReference}).`,
    user: req.user._id
  });

  await notifyAll([
    {
      audience: "admin",
      event: "payment_reported",
      bookingId: booking.bookingId,
      phone: getAdminWhatsAppNumber(),
      email: getAdminEmail(),
      subject: `QR payment reported - ${booking.bookingId}`,
      body: `Guest reported a QR payment of Rs ${booking.totalAmount} for table booking ${booking.bookingId} at ${booking.restaurantName}. Reference: ${booking.paymentReference}.`
    }
  ]);

  res.json({ booking, message: "Thanks! We will confirm your payment shortly." });
}
