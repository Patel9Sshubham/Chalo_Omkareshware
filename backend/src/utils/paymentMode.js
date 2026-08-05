/**
 * Online payments are behind a switch so the whole booking journey can be
 * exercised end to end before a live payment gateway is connected.
 *
 * PAYMENTS_ENABLED=false (default)
 *   Both payment options stay visible to the customer. Choosing "online" places
 *   the booking immediately and leaves it payable, instead of blocking on a
 *   gateway that is not configured yet.
 *
 * PAYMENTS_ENABLED=true
 *   The Razorpay checkout runs for real. Nothing else in the flow changes.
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

/** Normalises whatever the client sent into one of the two supported choices. */
export function normalizePaymentChoice(value = "cash") {
  const choice = String(value || "").trim().toLowerCase();
  const onlineAliases = ["online", "razorpay", "upi", "card", "netbanking", "gpay", "phonepe", "paytm"];
  return onlineAliases.includes(choice) ? "online" : "cash";
}

/**
 * Describes what should happen for the chosen option so controllers and the
 * frontend agree on one source of truth.
 */
export function resolvePaymentPlan(choice) {
  const normalized = normalizePaymentChoice(choice);

  if (normalized === "cash") {
    return {
      choice: "cash",
      storedMethod: "cash",
      paymentStatus: "pending",
      requiresCheckout: false,
      note: "Pay the driver in cash when the ride is completed."
    };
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
    choice: "online",
    storedMethod: "razorpay",
    paymentStatus: "pending",
    requiresCheckout: false,
    testMode: true,
    note: "Online payment is in test mode right now. Your booking is confirmed and the amount is payable on completion."
  };
}
