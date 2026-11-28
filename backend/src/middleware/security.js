import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import mongoose from "mongoose";
import { reportServerError } from "../utils/monitor.js";

export const isProduction = () => String(process.env.NODE_ENV || "").toLowerCase() === "production";

/**
 * Refuses to start a production server with a guessable secret. A weak JWT
 * secret lets anyone forge a login token, so this is a hard stop rather than a warning.
 */
export function assertProductionConfig(service) {
  if (!isProduction()) return;

  const problems = [];
  const secret = String(process.env.JWT_SECRET || "");
  if (secret.length < 32 || /replace|changeme|secret|password/i.test(secret)) {
    problems.push("JWT_SECRET must be a random string of at least 32 characters.");
  }
  const mongo = String(process.env.MONGO_URI || process.env.MONGODB_URI || "");
  if (/127\.0\.0\.1|localhost/.test(mongo)) {
    problems.push("MONGO_URI points at localhost. Use the production database.");
  }

  if (problems.length) {
    console.error(`\n[${service}] Refusing to start in production:\n - ${problems.join("\n - ")}\n`);
    process.exit(1);
  }

  const adminPassword = String(process.env.ADMIN_PASSWORD || "");
  if (/replace|admin@12345/i.test(adminPassword) || adminPassword.length < 10) {
    console.warn(`[${service}] ADMIN_PASSWORD looks weak. Change the admin password from Admin settings.`);
  }
}

/** Origins allowed to call the API from a browser. Same-origin requests need no entry. */
function allowedOrigins() {
  return String(process.env.CORS_ORIGINS || "")
    .split(",")
    .map((value) => value.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export function corsMiddleware() {
  const allowed = allowedOrigins();
  const localDev = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+)(:\d+)?$/;

  return cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true); // same-origin, curl, server-to-server
      if (allowed.includes(origin)) return callback(null, true);
      if (!isProduction() && localDev.test(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true
  });
}

export function securityHeaders() {
  return helmet({
    // The API only returns JSON and images; the HTML pages get their CSP from the web server.
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
  });
}

const tooMany = (_req, res) =>
  res.status(429).json({ message: "Too many attempts. Please wait a few minutes and try again." });

const base = { standardHeaders: "draft-7", legacyHeaders: false, handler: tooMany };

/** General ceiling per IP. Generous, because live-location updates are frequent. */
export const apiLimiter = rateLimit({
  ...base,
  windowMs: 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_API_PER_MIN || 600)
});

/** Sign-in endpoints: only failed attempts count, so honest users are never throttled. */
export const loginLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_LOGIN || 20),
  skipSuccessfulRequests: true
});

/** Map lookups (place suggestions, routes) are called while typing, so they get their own, higher ceiling. */
export const placesLimiter = rateLimit({
  ...base,
  windowMs: 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_PLACES_PER_MIN || 120)
});

/** Account creation and applications. */
export const signupLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_SIGNUP_PER_HOUR || 15)
});

/** Public forms that send mail to the team. Each route gets its own counter. */
export const formLimiter = () =>
  rateLimit({
    ...base,
    windowMs: 60 * 60 * 1000,
    limit: Number(process.env.RATE_LIMIT_FORM_PER_HOUR || 10)
  });

/** One-time-password requests: each route has its own counter, so OTPs cannot be mass-requested or guessed. */
export const otpLimiter = (perHour = 8) =>
  rateLimit({
    ...base,
    windowMs: 60 * 60 * 1000,
    limit: Number(process.env.RATE_LIMIT_OTP_PER_HOUR || perHour)
  });

/** File uploads: a driver sends up to six documents, so this allows more than a form does. */
export const uploadLimiter = () =>
  rateLimit({
    ...base,
    windowMs: 60 * 60 * 1000,
    limit: Number(process.env.RATE_LIMIT_UPLOAD_PER_HOUR || 40)
  });

/**
 * Per-account lockout on top of the per-IP limit: five wrong passwords lock that
 * account for fifteen minutes, so a botnet cannot guess one password from many IPs.
 */
const attempts = new Map();
const MAX_FAILURES = Number(process.env.LOGIN_MAX_FAILURES || 5);
const LOCK_MS = Number(process.env.LOGIN_LOCK_MINUTES || 15) * 60 * 1000;

export function lockRemainingSeconds(key) {
  const entry = attempts.get(key);
  if (!entry?.lockedUntil) return 0;
  const left = entry.lockedUntil - Date.now();
  if (left <= 0) {
    attempts.delete(key);
    return 0;
  }
  return Math.ceil(left / 1000);
}

export function recordLoginFailure(key) {
  const entry = attempts.get(key) || { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= MAX_FAILURES) {
    entry.lockedUntil = Date.now() + LOCK_MS;
    entry.count = 0;
  }
  attempts.set(key, entry);
}

/** How many wrong passwords remain before this account is locked. */
export function attemptsLeft(key) {
  const entry = attempts.get(key);
  return Math.max(0, MAX_FAILURES - (entry?.count || 0));
}

export function clearLoginFailures(key) {
  attempts.delete(key);
}

export function lockedResponse(res, seconds) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return res.status(429).json({
    message: `Too many wrong attempts. This account is locked for about ${minutes} more minute(s).`
  });
}

setInterval(() => {
  for (const key of attempts.keys()) lockRemainingSeconds(key);
}, 10 * 60 * 1000).unref();

/** Real health check: a server that cannot reach the database is not healthy. */
export function healthHandler(service) {
  return (_req, res) => {
    const dbUp = mongoose.connection.readyState === 1;
    res.status(dbUp ? 200 : 503).json({ ok: dbUp, service, database: dbUp ? "up" : "down", uptime: Math.round(process.uptime()) });
  };
}

export function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found.` });
}

/** Last-resort handler: hides internals from customers and alerts the team on real failures. */
export function errorHandler(service) {
  return (err, req, res, _next) => {
    const status = err.statusCode || err.status || 500;
    if (status >= 500) {
      console.error(err);
      reportServerError(err, req, service);
    }
    res.status(status).json({
      message: status >= 500 && isProduction() ? "Something went wrong. Please try again." : err.message || "Something went wrong."
    });
  };
}
