import crypto from "node:crypto";
import PricingSetting from "../models/PricingSetting.js";

/**
 * Platform commission and fare quotes.
 *
 *  - The commission percent is one admin-controlled number (Pricing > Global Settings).
 *    Drivers see: fare, the commission as a rupee amount, and what they take home.
 *  - A ride's commission follows the current setting until the ride is paid; at that
 *    moment it is frozen on the booking, so later changes never rewrite old earnings.
 *  - A quote locks the fare the rider saw. A booking made from a valid quote is charged
 *    exactly that amount, so the fare can never change between the screen and the ride.
 */
export const DEFAULT_COMMISSION_PERCENT = 3;

export const round2 = (value) => Math.round(Number(value || 0) * 100) / 100;

export async function getCommissionPercent() {
  const settings = await PricingSetting.findOne({ key: "default" }).select("commissionPercent").lean();
  const value = Number(settings?.commissionPercent);
  return Number.isFinite(value) && value >= 0 && value <= 50 ? value : DEFAULT_COMMISSION_PERCENT;
}

/** What the driver sees for a ride: fare, commission, take-home, and the fare's parts. */
export function payoutFor(booking, livePercent) {
  const plain = booking?.toObject ? booking.toObject() : booking || {};
  const frozen = plain.commissionPercent !== null && plain.commissionPercent !== undefined;
  const percent = frozen ? plain.commissionPercent : livePercent;
  const fare = Number(plain.totalAmount || 0);
  const commission = frozen && plain.commissionAmount != null ? plain.commissionAmount : round2((fare * percent) / 100);
  const driverEarning = frozen && plain.driverEarning != null ? plain.driverEarning : round2(fare - commission);
  return {
    percent,
    fare,
    commission,
    driverEarning,
    final: frozen,
    parts: {
      baseFare: plain.baseFare || 0,
      distanceFare: plain.distanceFare || 0,
      convenienceFee: plain.convenienceFee || 0,
      taxes: plain.taxes || 0,
      distanceKm: plain.distanceKm || 0
    }
  };
}

/** A booking as a plain object with its payout attached (for driver screens). */
export function withPayout(booking, livePercent) {
  const plain = booking?.toObject ? booking.toObject() : { ...booking };
  return { ...plain, payout: payoutFor(plain, livePercent) };
}

/** One readable line for emails and SMS: "Fare Rs 50, commission 3% = Rs 1.5, you get Rs 48.5". */
export function payoutLine(booking, livePercent) {
  const p = payoutFor(booking, livePercent);
  return `Fare Rs ${p.fare}, commission ${p.percent}% = Rs ${p.commission}, you get Rs ${p.driverEarning}`;
}

// ---- quotes -------------------------------------------------------------------------------------------

const QUOTE_MINUTES = 20;
const sign = (payload) => crypto.createHmac("sha256", process.env.JWT_SECRET || "chalo").update(payload).digest("base64url");
export const roundPoint = (p) => [Number(Number(p.lat).toFixed(4)), Number(Number(p.lng).toFixed(4))];

export function signQuote({ vehicleType, pickup, destination, fare }) {
  const body = {
    t: vehicleType,
    p: roundPoint(pickup),
    d: roundPoint(destination),
    f: {
      baseFare: fare.baseFare,
      distanceFare: fare.distanceFare,
      convenienceFee: fare.convenienceFee,
      taxes: fare.taxes,
      totalAmount: fare.totalAmount,
      distanceKm: fare.distanceKm,
      timeMinutes: fare.timeMinutes
    },
    exp: Date.now() + QUOTE_MINUTES * 60 * 1000
  };
  const payload = Buffer.from(JSON.stringify(body)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** Returns the locked fare when the quote is genuine, unexpired and matches this trip; otherwise null. */
export function readQuote(token, { vehicleType, pickup, destination }) {
  try {
    const [payload, signature] = String(token || "").split(".");
    if (!payload || !signature) return null;
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
    const body = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!body.exp || body.exp < Date.now() || body.t !== vehicleType) return null;
    if (JSON.stringify(body.p) !== JSON.stringify(roundPoint(pickup)) || JSON.stringify(body.d) !== JSON.stringify(roundPoint(destination))) return null;
    return body.f;
  } catch {
    return null;
  }
}
