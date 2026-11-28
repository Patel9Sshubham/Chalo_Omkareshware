import PaymentSetting from "../models/PaymentSetting.js";

/**
 * Payment options
 *
 *   cash    Pay the driver after the ride, or pay at the restaurant.
 *   qr      Scan the business QR code (managed by the admin) and pay by any UPI app.
 *   online  Payment gateway. Shown as "coming soon" until a gateway is switched on.
 *
 * The gateway is only considered live when PAYMENTS_ENABLED is on AND real
 * Razorpay keys exist. Until then the "online" option cannot be chosen.
 */
export function arePaymentsEnabled() {
  const flag = String(process.env.PAYMENTS_ENABLED || "").trim().toLowerCase();
  if (!flag) return false;
  return ["1", "true", "yes", "on"].includes(flag);
}

export function hasRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  const looksPlaceholder = /replace|your_/i.test(`${keyId}${keySecret}`);
  return Boolean(keyId && keySecret) && !looksPlaceholder;
}

export function isOnlineCheckoutLive() {
  return arePaymentsEnabled() && hasRazorpayCredentials();
}

/** Normalises whatever the client sent into one of the supported choices. */
export function normalizePaymentChoice(value = "cash") {
  const choice = String(value || "").trim().toLowerCase();
  if (["qr", "scan", "scan_qr", "qr_code", "upi_qr"].includes(choice)) return "qr";
  const onlineAliases = ["online", "razorpay", "upi", "card", "netbanking", "gpay", "phonepe", "paytm"];
  return onlineAliases.includes(choice) ? "online" : "cash";
}

/** The admin-managed QR details, or null while no QR code has been published. */
export async function getActiveQr() {
  const setting = await PaymentSetting.findOne({ key: "default" }).lean();
  if (!setting || !setting.qrEnabled || !setting.qrImageUrl) return null;
  return {
    imageUrl: setting.qrImageUrl,
    upiId: setting.upiId || "",
    payeeName: setting.payeeName || "",
    instructions: setting.instructions || ""
  };
}

const NOTES = {
  ride: {
    cash: "Pay the driver in cash when the ride is completed.",
    qr: "Scan the QR code below to pay the fare. You can pay before or after the ride."
  },
  table: {
    cash: "Pay the bill at the restaurant when you visit.",
    qr: "Scan the QR code below to pay. You can also pay at the restaurant."
  }
};

/**
 * Describes what should happen for the chosen option so controllers and the
 * frontend agree on one source of truth. `unavailable` plans carry the message
 * to send back instead of creating a booking.
 */
export async function resolvePaymentPlan(choice, { kind = "ride" } = {}) {
  const normalized = normalizePaymentChoice(choice);
  const notes = NOTES[kind] || NOTES.ride;

  if (normalized === "cash") {
    return { choice: "cash", storedMethod: "cash", paymentStatus: "pending", requiresCheckout: false, note: notes.cash };
  }

  if (normalized === "qr") {
    const qr = await getActiveQr();
    if (!qr) {
      return { unavailable: true, message: "QR payment is not set up yet. Please choose cash for now." };
    }
    return { choice: "qr", storedMethod: "qr", paymentStatus: "pending", requiresCheckout: false, note: notes.qr, qr };
  }

  if (isOnlineCheckoutLive()) {
    return {
      choice: "online",
      storedMethod: "razorpay",
      paymentStatus: "pending",
      requiresCheckout: true,
      note: "Complete the online payment to confirm this booking."
    };
  }

  return {
    unavailable: true,
    comingSoon: true,
    message: "Online payment is coming soon. Please choose cash or scan the QR code."
  };
}
