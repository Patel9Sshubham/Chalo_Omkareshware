import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { clearLoginFailures, lockedResponse, lockRemainingSeconds, recordLoginFailure } from "../middleware/security.js";

function buildToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function safeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatar: user.avatar || "",
    role: user.role
  };
}

export async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password || typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ message: "Email and password are required." });
  }

  const lockKey = `admin:${email.toLowerCase()}`;
  const locked = lockRemainingSeconds(lockKey);
  if (locked) return lockedResponse(res, locked);

  const user = await User.findOne({ email: email.toLowerCase(), role: "admin" }).select("+password");
  if (!user) {
    recordLoginFailure(lockKey);
    return res.status(401).json({ message: "Invalid admin credentials." });
  }

  const matched = await bcrypt.compare(password, user.password);
  if (!matched) {
    recordLoginFailure(lockKey);
    return res.status(401).json({ message: "Invalid admin credentials." });
  }

  clearLoginFailures(lockKey);

  const token = buildToken(user._id);
  res.json({ token, user: safeUser(user) });
}

export async function me(req, res) {
  res.json({ user: safeUser(req.user) });
}

export { safeUser };
