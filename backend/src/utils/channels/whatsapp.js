import { normalizePhoneNumber } from "../messaging.js";

function looksPlaceholder(value = "") {
  return /replace|your_|^AC_replace/i.test(String(value));
}

export function isWhatsAppConfigured() {
  const sid = process.env.WHATSAPP_ACCOUNT_SID || "";
  const token = process.env.WHATSAPP_AUTH_TOKEN || "";
  const from = process.env.WHATSAPP_FROM_NUMBER || "";
  return Boolean(sid && token && from) && !looksPlaceholder(`${sid}${token}`);
}

export async function sendWhatsApp({ to, body }) {
  const recipient = normalizePhoneNumber(to);

  if (!recipient) {
    return { status: "skipped", reason: "no_recipient_number", provider: "twilio" };
  }

  if (!isWhatsAppConfigured()) {
    console.info(`[whatsapp:simulated] -> ${recipient}\n${body}\n`);
    return { status: "simulated", reason: "missing_credentials", provider: "twilio" };
  }

  const accountSid = process.env.WHATSAPP_ACCOUNT_SID;
  const authToken = process.env.WHATSAPP_AUTH_TOKEN;
  const from = process.env.WHATSAPP_FROM_NUMBER;

  try {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        From: `whatsapp:${normalizePhoneNumber(from)}`,
        To: `whatsapp:${recipient}`,
        Body: body
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`WhatsApp send failed for ${recipient}: ${errorText}`);
      return { status: "failed", reason: errorText.slice(0, 400), provider: "twilio" };
    }

    const payload = await response.json().catch(() => ({}));
    return { status: "sent", providerId: payload.sid || "", provider: "twilio" };
  } catch (error) {
    console.error(`WhatsApp send error for ${recipient}:`, error.message);
    return { status: "failed", reason: error.message, provider: "twilio" };
  }
}
