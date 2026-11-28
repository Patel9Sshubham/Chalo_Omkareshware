import mongoose from "mongoose";

const tableBookingSchema = new mongoose.Schema(
  {
    bookingId: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    listing: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", required: true },
    restaurantName: { type: String, required: true },
    restaurantSlug: { type: String, default: "" },
    restaurantContact: { type: String, default: "" },
    guestName: { type: String, required: true },
    guestPhone: { type: String, required: true },
    bookingDate: { type: String, required: true },
    bookingTime: { type: String, required: true },
    guests: { type: Number, required: true, min: 1, max: 40 },
    notes: { type: String, default: "" },
    perGuestAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    paymentChoice: { type: String, enum: ["cash", "qr", "online"], default: "cash" },
    paymentMethod: { type: String, enum: ["cash", "qr", "razorpay"], default: "cash" },
    paymentReference: { type: String, default: "" },
    paymentReportedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    paymentStatus: { type: String, enum: ["pending", "paid", "failed", "refunded"], default: "pending" },
    status: {
      type: String,
      enum: ["pending", "confirmed", "seated", "completed", "cancelled"],
      default: "pending"
    },
    cancellationReason: { type: String, default: "" }
  },
  { timestamps: true }
);

export default mongoose.models.TableBooking || mongoose.model("TableBooking", tableBookingSchema);
