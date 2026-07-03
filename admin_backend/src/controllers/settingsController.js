import bcrypt from "bcryptjs";
import User from "../models/User.js";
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
