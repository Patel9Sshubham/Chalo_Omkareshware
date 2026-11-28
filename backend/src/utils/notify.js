import MessageLog from "../models/MessageLog.js";
import { normalizePhoneNumber } from "./messaging.js";
import { getEmailProvider, isEmailConfigured, sendEmail } from "./channels/email.js";
import { getSmsProvider, isSmsConfigured, sendSms, toSmsBody } from "./channels/sms.js";
import { isWhatsAppConfigured, sendWhatsApp } from "./channels/whatsapp.js";

/**
 * A channel can be turned off outright with NOTIFY_CHANNELS, e.g.
 * NOTIFY_CHANNELS=email,sms while WhatsApp approval is still pending.
 * Left unset, every channel is attempted.
 */
function enabledChannels() {
  const raw = String(process.env.NOTIFY_CHANNELS || "").trim().toLowerCase();
  if (!raw) return ["whatsapp", "sms", "email"];
  return raw
    .split(",")
    .map((value) => value.trim())
    .filter((value) => ["whatsapp", "sms", "email"].includes(value));
}

export function getChannelStatus() {
  const enabled = enabledChannels();
  return {
    enabled,
    whatsapp: { enabled: enabled.includes("whatsapp"), configured: isWhatsAppConfigured() },
    sms: { enabled: enabled.includes("sms"), configured: isSmsConfigured(), provider: getSmsProvider() || null },
    email: { enabled: enabled.includes("email"), configured: isEmailConfigured(), provider: getEmailProvider() }
  };
}

async function record(entry) {
  try {
    await MessageLog.create(entry);
  } catch (error) {
    console.error("Could not write message log:", error.message);
  }
}

/**
 * Delivers one notification across every enabled channel and records the outcome
 * of each attempt. Always resolves: a provider outage must never fail the
 * booking that triggered the notification.
 *
 * @param {object}  message
 * @param {string}  message.audience  who this is for (user | driver | admin | restaurant)
 * @param {string}  message.event     machine-readable reason, used for grouping in the outbox
 * @param {string}  [message.phone]   WhatsApp / SMS recipient
 * @param {string}  [message.email]   email recipient
 * @param {string}  message.subject   email subject line
 * @param {string}  message.body      plain-text body used by every channel
 * @param {string}  [message.smsBody] shorter variant; defaults to a trimmed body
 */
export async function notify(message) {
  if (!message) return [];

  const {
    audience = "user",
    event = "generic",
    phone = "",
    email = "",
    subject = "Chalo Omkareshwar update",
    body = "",
    smsBody,
    cta,
    replyTo,
    bookingId = "",
    logBody
  } = message;

  if (!body) return [];

  const channels = enabledChannels();
  const recipientPhone = normalizePhoneNumber(phone);
  const results = [];

  const attempts = [];

  if (channels.includes("whatsapp") && recipientPhone) {
    attempts.push(
      sendWhatsApp({ to: recipientPhone, body }).then((result) => ({
        ...result,
        channel: "whatsapp",
        to: recipientPhone,
        body
      }))
    );
  }

  if (channels.includes("sms") && recipientPhone) {
    const text = smsBody || toSmsBody(body);
    attempts.push(
      sendSms({ to: recipientPhone, body: text }).then((result) => ({
        ...result,
        channel: "sms",
        to: recipientPhone,
        body: text
      }))
    );
  }

  if (channels.includes("email") && email) {
    attempts.push(
      sendEmail({ to: email, subject, body, cta, replyTo }).then((result) => ({
        ...result,
        channel: "email",
        to: email,
        subject,
        body
      }))
    );
  }

  const settled = await Promise.all(attempts);

  for (const result of settled) {
    results.push(result);
    await record({
      channel: result.channel,
      audience,
      event,
      to: result.to,
      subject: result.subject || "",
      body: logBody ?? result.body,
      status: result.status,
      reason: result.reason || "",
      providerId: result.providerId || "",
      provider: result.provider || "",
      bookingId
    });
  }

  return results;
}

/** Sends several notifications concurrently, ignoring falsy entries. */
export async function notifyAll(messages = []) {
  return Promise.all(messages.filter(Boolean).map((message) => notify(message)));
}
