import mongoose from "mongoose";

/**
 * Offline-payment details the admin controls from the admin website: the QR code
 * customers scan, plus the UPI id and instructions shown next to it.
 */
const paymentSettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    qrEnabled: { type: Boolean, default: false },
    qrImageUrl: { type: String, default: "" },
    upiId: { type: String, default: "" },
    payeeName: { type: String, default: "" },
    instructions: { type: String, default: "" }
  },
  { timestamps: true }
);

export default mongoose.models.PaymentSetting || mongoose.model("PaymentSetting", paymentSettingSchema);
