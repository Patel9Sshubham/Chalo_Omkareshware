import mongoose from "mongoose";

/**
 * Every outbound notification is recorded here, on every channel, whether it
 * was actually delivered or only simulated. This is what makes the notification
 * flow reviewable before real provider credentials are configured: the admin
 * site can show exactly which message was meant for whom, and on which channel.
 */
const messageLogSchema = new mongoose.Schema(
  {
    channel: { type: String, enum: ["whatsapp", "sms", "email"], required: true },
    audience: { type: String, enum: ["user", "driver", "admin", "restaurant"], required: true },
    event: { type: String, required: true },
    to: { type: String, default: "" },
    subject: { type: String, default: "" },
    body: { type: String, required: true },
    status: { type: String, enum: ["sent", "simulated", "failed", "skipped"], required: true },
    reason: { type: String, default: "" },
    providerId: { type: String, default: "" },
    provider: { type: String, default: "" },
    bookingId: { type: String, default: "" }
  },
  { timestamps: true }
);

messageLogSchema.index({ createdAt: -1 });

export default mongoose.models.MessageLog || mongoose.model("MessageLog", messageLogSchema);
