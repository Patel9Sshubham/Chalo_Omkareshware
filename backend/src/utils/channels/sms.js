import { normalizePhoneNumber } from "../messaging.js";

function looksPlaceholder(value = "") {
  return /replace|your_|^AC_replace/i.test(String(value));
}

/**
 * Which SMS gateway to use. Fast2SMS and MSG91 are the usual choices for Indian
 * numbers; Twilio is here so a project already using Twilio for WhatsApp can
 * reuse the same account.
 */
export function getSmsProvider() {
  const explicit = String(process.env.SMS_PROVIDER || "").trim().toLowerCase();
  if (explicit) return explicit;

  if (process.env.FAST2SMS_API_KEY) return "fast2sms";
  if (process.env.MSG91_AUTH_KEY) return "msg91";
  if (process.env.TWILIO_SMS_FROM || process.env.WHATSAPP_ACCOUNT_SID) return "twilio";
  return "";
}

export function isSmsConfigured() {
  const provider = getSmsProvider();

  if (provider === "fast2sms") {
    const key = process.env.FAST2SMS_API_KEY || "";
    return Boolean(key) && !looksPlaceholder(key);
  }

  if (provider === "msg91") {
    const key = process.env.MSG91_AUTH_KEY || "";
    const sender = process.env.MSG91_SENDER_ID || "";
    return Boolean(key && sender) && !looksPlaceholder(`${key}${sender}`);
  }

  if (provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID || process.env.WHATSAPP_ACCOUNT_SID || "";
    const token = process.env.TWILIO_AUTH_TOKEN || process.env.WHATSAPP_AUTH_TOKEN || "";
    const from = process.env.TWILIO_SMS_FROM || "";
    return Boolean(sid && token && from) && !looksPlaceholder(`${sid}${token}`);
  }

  return false;
}

/** SMS is billed per 160-character segment, so long bodies are trimmed. */
export function toSmsBody(body = "", limit = Number(process.env.SMS_MAX_LENGTH || 320)) {
  const flat = String(body).replace(/\s*\n\s*/g, " | ").replace(/\s{2,}/g, " ").trim();
  return flat.length > limit ? `${flat.slice(0, limit - 3)}...` : flat;
}

async function sendViaFast2Sms(recipient, message) {
  // Fast2SMS only accepts bare 10-digit Indian numbers.
  const local = recipient.replace(/^\+91/, "").replace(/\D/g, "").slice(-10);

  const response = await fetch("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST",
    headers: {
      authorization: process.env.FAST2SMS_API_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      route: process.env.FAST2SMS_ROUTE || "q",
      message,
      numbers: local,
      flash: 0
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.return === false) {
    throw new Error(payload.message || `Fast2SMS responded with ${response.status}`);
  }
  return { providerId: payload.request_id || "" };
}

async function sendViaMsg91(recipient, message) {
  const response = await fetch("https://api.msg91.com/api/v2/sendsms", {
    method: "POST",
    headers: {
      authkey: process.env.MSG91_AUTH_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      sender: process.env.MSG91_SENDER_ID,
      route: process.env.MSG91_ROUTE || "4",
      country: process.env.DEFAULT_COUNTRY_CODE || "91",
      sms: [{ message, to: [recipient.replace(/^\+/, "")] }]
    })
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.type === "error") {
    throw new Error(payload.message || `MSG91 responded with ${response.status}`);
  }
  return { providerId: payload.message || "" };
}

async function sendViaTwilio(recipient, message) {
  const sid = process.env.TWILIO_ACCOUNT_SID || process.env.WHATSAPP_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN || process.env.WHATSAPP_AUTH_TOKEN;

  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams({
      From: process.env.TWILIO_SMS_FROM,
      To: recipient,
      Body: message
    })
  });

  if (!response.ok) {
    throw new Error((await response.text()).slice(0, 300));
  }
  const payload = await response.json().catch(() => ({}));
  return { providerId: payload.sid || "" };
}

export async function sendSms({ to, body }) {
  const recipient = normalizePhoneNumber(to);
  const provider = getSmsProvider();
  const message = toSmsBody(body);

  if (!recipient) {
    return { status: "skipped", reason: "no_recipient_number", provider };
  }

  if (!isSmsConfigured()) {
    console.info(`[sms:simulated] -> ${recipient}\n${message}\n`);
    return { status: "simulated", reason: "missing_sms_credentials", provider: provider || "none" };
  }

  try {
    let result;
    if (provider === "fast2sms") result = await sendViaFast2Sms(recipient, message);
    else if (provider === "msg91") result = await sendViaMsg91(recipient, message);
    else if (provider === "twilio") result = await sendViaTwilio(recipient, message);
    else return { status: "skipped", reason: "unknown_sms_provider", provider };

    return { status: "sent", providerId: result.providerId, provider };
  } catch (error) {
    console.error(`SMS send failed for ${recipient}:`, error.message);
    return { status: "failed", reason: error.message, provider };
  }
}
