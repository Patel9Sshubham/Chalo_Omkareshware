import mongoose from "mongoose";

const driverSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    address: { type: String, default: "" },
    vehicleType: { type: String, required: true },
    vehicleNumber: { type: String, required: true },
    licenseNumber: { type: String, required: true },
    aadharNumber: { type: String, required: true },
    experienceYears: { type: Number, default: 0 },
    // Drivers sign in with mobile + password. Older records predate this field,
    // so it stays optional and the admin can issue a password for them.
    password: { type: String, default: "", select: false },
    passwordUpdatedAt: { type: Date, default: null },
    // Forgot-password OTP: only a hash is stored, and it expires after ten minutes.
    resetOtpHash: { type: String, default: "", select: false },
    resetOtpExpires: { type: Date, default: null, select: false },
    resetOtpAttempts: { type: Number, default: 0, select: false },
    resetOtpSentAt: { type: Date, default: null, select: false },
    documents: {
      driverPhoto: { type: String, default: "" },
      licenseCopy: { type: String, default: "" },
      rcBook: { type: String, default: "" },
      aadharCard: { type: String, default: "" },
      vehiclePhoto: { type: String, default: "" },
      insuranceCopy: { type: String, default: "" }
    },
    status: {
      type: String,
      enum: ["pending", "under_review", "approved", "rejected", "active"],
      default: "pending"
    },
    // Why an application was rejected, so the driver can fix it and re-apply.
    rejectionReason: { type: String, default: "" },
    rating: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    // Presence: a driver receives ride requests only while online with a fresh position.
    isOnline: { type: Boolean, default: false },
    location: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracy: { type: Number, default: null },
      updatedAt: { type: Date, default: null }
    },
    totalRides: { type: Number, default: 0 },
    earnings: { type: Number, default: 0 },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
  },
  { timestamps: true }
);

export default mongoose.models.Driver || mongoose.model("Driver", driverSchema);
