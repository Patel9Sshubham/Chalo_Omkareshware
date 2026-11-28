import crypto from "crypto";
import Razorpay from "razorpay";
import Booking from "../models/Booking.js";
import Payment from "../models/Payment.js";
import Notification from "../models/Notification.js";
import {
  arePaymentsEnabled,
  getActiveQr,
  hasRazorpayCredentials,
  isOnlineCheckoutLive
} from "../utils/paymentMode.js";

/** Tells the frontend which payment options it should offer right now. */
export async function getPaymentConfig(_req, res) {
  const live = isOnlineCheckoutLive();
  const qr = await getActiveQr();

  const options = [
    {
      value: "cash",
      label: "Pay cash",
      description: "Pay the driver in cash after the ride, or pay at the restaurant.",
      available: true
    }
  ];

  if (qr) {
    options.push({
      value: "qr",
      label: "Scan QR code",
      description: "Scan our QR code and pay with any UPI app.",
      available: true
    });
  }

  options.push({
    value: "online",
    label: "Pay online",
    description: live
      ? "Pay securely with UPI, card or net banking."
      : "UPI, cards and net banking through our payment gateway.",
    available: live,
    comingSoon: !live
  });

  res.json({
    onlineCheckoutLive: live,
    paymentsEnabled: arePaymentsEnabled(),
    gatewayConfigured: hasRazorpayCredentials(),
    qr,
    options
  });
}

function getRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required in backend/.env");
  }

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret
  });
}

function getCurrency() {
  return (process.env.PAYMENT_CURRENCY || "INR").toUpperCase();
}

async function syncBookingPaymentSuccess(booking, paymentId, orderId, signature) {
  booking.paymentStatus = "paid";
  booking.status = "driver_assigned";
  await booking.save();

  const payment = await Payment.findOneAndUpdate(
    { bookingId: booking.bookingId },
    {
      booking: booking._id,
      bookingId: booking.bookingId,
      user: booking.user,
      amount: booking.totalAmount,
      paymentMethod: "razorpay",
      provider: "razorpay",
      status: "paid",
      transactionId: paymentId,
      currency: getCurrency(),
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: signature
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  await Notification.create({
    audience: "user",
    type: "payment_success",
    title: "Payment Successful",
    message: `Payment for booking ${booking.bookingId} was completed.`,
    booking: booking._id,
    user: booking.user
  });

  await Notification.create({
    audience: "admin",
    type: "payment_success",
    title: "Payment Successful",
    message: `Booking ${booking.bookingId} payment completed.`,
    booking: booking._id,
    user: booking.user
  });

  return payment;
}

export async function createRazorpayOrder(req, res) {
  const { bookingId } = req.body;
  if (!bookingId) {
    return res.status(400).json({ message: "bookingId is required." });
  }

  if (!isOnlineCheckoutLive()) {
    return res.status(503).json({
      message:
        "Online payment is switched off for testing. The booking is already placed and the amount is payable on completion.",
      testMode: true
    });
  }

  // Scope by owner: without this any signed-in user could open a checkout for
  // someone else's booking and read that customer's contact details back.
  const booking = await Booking.findOne({ bookingId, user: req.user._id }).populate("user", "name email phone");
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const razorpay = getRazorpayClient();
  const amount = Math.round(Number(booking.totalAmount || 0) * 100);

  if (!amount || amount < 100) {
    return res.status(400).json({ message: "Invalid booking amount." });
  }

  const order = await razorpay.orders.create({
    amount,
    currency: getCurrency(),
    receipt: booking.bookingId,
    notes: {
      bookingId: booking.bookingId,
      userId: String(booking.user._id)
    }
  });

  await Payment.findOneAndUpdate(
    { bookingId: booking.bookingId },
    {
      booking: booking._id,
      bookingId: booking.bookingId,
      user: booking.user._id,
      amount: booking.totalAmount,
      paymentMethod: "razorpay",
      provider: "razorpay",
      status: "pending",
      currency: getCurrency(),
      razorpayOrderId: order.id
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.json({
    keyId: process.env.RAZORPAY_KEY_ID,
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    booking: {
      bookingId: booking.bookingId,
      totalAmount: booking.totalAmount,
      pickup: booking.pickup,
      destination: booking.destination,
      user: {
        name: booking.user.name,
        email: booking.user.email,
        phone: booking.user.phone
      }
    }
  });
}

export async function verifyRazorpayPayment(req, res) {
  const {
    bookingId,
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature
  } = req.body;

  if (!bookingId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return res.status(400).json({ message: "Missing Razorpay payment details." });
  }

  const booking = await Booking.findOne({ bookingId, user: req.user._id });
  if (!booking) {
    return res.status(404).json({ message: "Booking not found." });
  }

  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "")
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  if (expectedSignature !== razorpaySignature) {
    return res.status(400).json({ message: "Invalid payment signature." });
  }

  await syncBookingPaymentSuccess(booking, razorpayPaymentId, razorpayOrderId, razorpaySignature);

  res.json({ success: true });
}

export async function getMyPayments(req, res) {
  const payments = await Payment.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .populate("booking", "bookingId pickup destination totalAmount");
  res.json({ payments });
}
