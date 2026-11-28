import bcrypt from "bcryptjs";
import User from "../models/User.js";
import PaymentSetting from "../models/PaymentSetting.js";
import { safeUser } from "./authController.js";

export async function updateAdminPassword(req, res) {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ message: "Current and new password are required." });
  }

  if (String(newPassword).length < 6) {
    return res.status(400).json({ message: "New password must be at least 6 characters." });
  }

  const admin = await User.findById(req.user._id).select("+password");
  if (!admin || admin.role !== "admin") {
    return res.status(403).json({ message: "Admin access required." });
  }

  const matched = await bcrypt.compare(currentPassword, admin.password);
  if (!matched) {
    return res.status(400).json({ message: "Current password is incorrect." });
  }

  admin.password = await bcrypt.hash(newPassword, 10);
  await admin.save();

  res.json({ success: true, message: "Password updated successfully." });
}

export async function updateAdminProfile(req, res) {
  const { name, email, phone, avatar } = req.body;
  const admin = await User.findById(req.user._id);

  if (!admin || admin.role !== "admin") {
    return res.status(403).json({ message: "Admin access required." });
  }

  const nextName = String(name || "").trim();
  const nextEmail = String(email || "").trim().toLowerCase();
  const nextPhone = String(phone || "").trim();
  const nextAvatar = String(avatar || "").trim();

  if (!nextName) {
    return res.status(400).json({ message: "Name is required." });
  }

  if (!nextEmail || !/^\S+@\S+\.\S+$/.test(nextEmail)) {
    return res.status(400).json({ message: "Valid email is required." });
  }

  const duplicateEmail = await User.findOne({ email: nextEmail, _id: { $ne: admin._id } });
  if (duplicateEmail) {
    return res.status(409).json({ message: "Email is already in use by another account." });
  }

  admin.name = nextName;
  admin.email = nextEmail;
  admin.phone = nextPhone;
  admin.avatar = nextAvatar;

  await admin.save();

  return res.json({
    success: true,
    message: "Profile updated successfully.",
    user: safeUser(admin)
  });
}

const UPI_PATTERN = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;

function publicPaymentSetting(setting) {
  return {
    qrEnabled: Boolean(setting?.qrEnabled),
    qrImageUrl: setting?.qrImageUrl || "",
    upiId: setting?.upiId || "",
    payeeName: setting?.payeeName || "",
    instructions: setting?.instructions || "",
    updatedAt: setting?.updatedAt || null
  };
}

export async function getPaymentSettings(_req, res) {
  const setting = await PaymentSetting.findOne({ key: "default" }).lean();
  res.json({ settings: publicPaymentSetting(setting) });
}

export async function updatePaymentSettings(req, res) {
  const qrImageUrl = String(req.body?.qrImageUrl || "").trim();
  const upiId = String(req.body?.upiId || "").trim();
  const payeeName = String(req.body?.payeeName || "").trim().slice(0, 80);
  const instructions = String(req.body?.instructions || "").trim().slice(0, 400);
  const qrEnabled = Boolean(req.body?.qrEnabled);

  if (qrImageUrl && !/^(\/api\/media\/[0-9a-f]{24}|https?:\/\/\S+)$/i.test(qrImageUrl)) {
    return res.status(400).json({ message: "Upload the QR code image again, the saved link is not valid." });
  }
  if (upiId && !UPI_PATTERN.test(upiId)) {
    return res.status(400).json({ message: "UPI ID looks wrong. It should look like name@bank." });
  }
  if (qrEnabled && !qrImageUrl) {
    return res.status(400).json({ message: "Upload your QR code image before turning QR payments on." });
  }

  const setting = await PaymentSetting.findOneAndUpdate(
    { key: "default" },
    { key: "default", qrEnabled, qrImageUrl, upiId, payeeName, instructions },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.json({ success: true, message: "Payment settings saved.", settings: publicPaymentSetting(setting) });
}
