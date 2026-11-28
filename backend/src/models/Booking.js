import mongoose from "mongoose";

const bookingSchema = new mongoose.Schema(
  {
    bookingId: { type: String, required: true, unique: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: "Driver", default: null },
    pickup: { type: String, required: true },
    destination: { type: String, required: true },
    vehicleType: { type: String, required: true },
    routeName: { type: String, default: "" },
    distanceKm: { type: Number, default: 0 },
    estimatedTimeMinutes: { type: Number, default: 0 },
    bookingDate: { type: String, default: "" },
    bookingTime: { type: String, default: "" },
    notes: { type: String, default: "" },
    // Where the rider actually was when the ride was requested.
    pickupLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracy: { type: Number, default: null },
      capturedAt: { type: Date, default: null }
    },
    // Latest position reported by the rider's browser while the ride is active.
    liveLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracy: { type: Number, default: null },
      updatedAt: { type: Date, default: null }
    },
    // True only while the rider has agreed to share their position with the driver.
    shareLocation: { type: Boolean, default: false },
    // Latest position reported by the driver's browser once the ride is accepted.
    driverLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracy: { type: Number, default: null },
      updatedAt: { type: Date, default: null }
    },
    // Drivers who turned this ride down, so it is never offered to them again.
    rejectedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "Driver" }],
    // Where the rider is going, and the road line between pickup and destination (for the live map).
    destinationCoords: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null }
    },
    routeGeometry: { type: [[Number]], default: [] },
    // 4-digit code the rider tells the driver at pickup. The ride only starts when the driver enters it.
    startPin: { type: String, select: false, default: "" },
    pinAttempts: { type: Number, default: 0 },
    tripStartedAt: { type: Date, default: null },
    tripCompletedAt: { type: Date, default: null },
    rating: {
      stars: { type: Number, default: null, min: 1, max: 5 },
      comment: { type: String, default: "" },
      ratedAt: { type: Date, default: null }
    },
    // Where the pickup actually is, used to find the nearest driver (rider GPS, a listing, or a map lookup).
    pickupCoords: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      source: { type: String, default: "" }
    },
    // Dispatch bookkeeping: when the current driver was asked and how far they were.
    dispatch: {
      offeredAt: { type: Date, default: null },
      offeredDistanceKm: { type: Number, default: null },
      attempts: { type: Number, default: 0 },
      noDriverNotifiedAt: { type: Date, default: null }
    },
    customerName: { type: String, default: "" },
    customerPhone: { type: String, default: "" },
    baseFare: { type: Number, default: 0 },
    distanceFare: { type: Number, default: 0 },
    convenienceFee: { type: Number, default: 0 },
    taxes: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    // Frozen when the ride is paid, so later commission changes never rewrite old earnings.
    commissionPercent: { type: Number, default: null },
    commissionAmount: { type: Number, default: null },
    driverEarning: { type: Number, default: null },
    paymentMethod: { type: String, enum: ["razorpay", "upi", "gpay", "phonepe", "paytm", "card", "netbanking", "cash", "qr"], default: "cash" },
    paymentChoice: { type: String, enum: ["cash", "qr", "online"], default: "cash" },
    // Transaction / UTR number the rider typed after paying through the QR code.
    paymentReference: { type: String, default: "" },
    paymentReportedAt: { type: Date, default: null },
    paidAt: { type: Date, default: null },
    paymentStatus: { type: String, enum: ["pending", "paid", "failed", "refunded", "partially_refunded"], default: "pending" },
    status: {
      type: String,
      enum: ["pending", "driver_assigned", "driver_reached", "ride_started", "ride_completed", "payment_settled", "cancelled"],
      default: "pending"
    },
    cancellationReason: { type: String, default: "" },
    cancellationFee: { type: Number, default: 0 },
    driverContact: { type: String, default: "" },
    driverName: { type: String, default: "" },
    driverVehicleNumber: { type: String, default: "" }
  },
  { timestamps: true }
);

export default mongoose.models.Booking || mongoose.model("Booking", bookingSchema);
