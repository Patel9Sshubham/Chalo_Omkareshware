import Payment from "../models/Payment.js";
import Driver from "../models/Driver.js";
import Notification from "../models/Notification.js";
import { getCommissionPercent, round2 } from "./commission.js";

/**
 * Marks a ride as paid. Used by the driver ("cash collected / QR payment seen")
 * and by the admin ("payment received"), so earnings, the payment record and the
 * rider's notification are always updated the same way and only once.
 */
export async function settleBookingPayment(booking, { reference = "" } = {}) {
  if (booking.paymentStatus === "paid") return booking;

  const cleanReference = String(reference || "").trim().slice(0, 80);
  // The commission in force right now is frozen on this ride; the driver is credited what remains.
  const percent = await getCommissionPercent();
  const fare = Number(booking.totalAmount || 0);
  booking.commissionPercent = percent;
  booking.commissionAmount = round2((fare * percent) / 100);
  booking.driverEarning = round2(fare - booking.commissionAmount);

  booking.paymentStatus = "paid";
  booking.paidAt = new Date();
  if (cleanReference) booking.paymentReference = cleanReference;
  if (booking.status === "ride_completed") booking.status = "payment_settled";
  await booking.save();

  await Payment.findOneAndUpdate(
    { bookingId: booking.bookingId },
    {
      booking: booking._id,
      bookingId: booking.bookingId,
      user: booking.user?._id || booking.user,
      amount: booking.totalAmount,
      paymentMethod: booking.paymentMethod,
      provider: booking.paymentChoice === "qr" ? "qr" : booking.paymentChoice === "cash" ? "cash" : "razorpay",
      status: "paid",
      transactionId: booking.paymentReference || "",
      currency: process.env.PAYMENT_CURRENCY || "inr"
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  if (booking.driver) {
    await Driver.updateOne(
      { _id: booking.driver?._id || booking.driver },
      { $inc: { earnings: booking.driverEarning, totalRides: 1 } }
    );
  }

  await Notification.create({
    audience: "user",
    type: "payment_received",
    title: "Payment Received",
    message: `We received Rs ${booking.totalAmount} for booking ${booking.bookingId}. Thank you!`,
    booking: booking._id,
    user: booking.user?._id || booking.user
  });

  return booking;
}

/** Same idea for restaurant table reservations. */
export async function settleTableBookingPayment(tableBooking, { reference = "" } = {}) {
  if (tableBooking.paymentStatus === "paid") return tableBooking;

  const cleanReference = String(reference || "").trim().slice(0, 80);
  tableBooking.paymentStatus = "paid";
  tableBooking.paidAt = new Date();
  if (cleanReference) tableBooking.paymentReference = cleanReference;
  await tableBooking.save();

  await Notification.create({
    audience: "user",
    type: "payment_received",
    title: "Payment Received",
    message: `We received your payment for table booking ${tableBooking.bookingId}.`,
    user: tableBooking.user?._id || tableBooking.user
  });

  return tableBooking;
}
