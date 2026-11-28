import nodemailer from "nodemailer";

let cachedTransport;
let cachedKey = "";

function looksPlaceholder(value = "") {
  return /replace|your_|example\.com|<.*>/i.test(String(value));
}

function resendKey() {
  return String(process.env.RESEND_API_KEY || "").trim();
}

function resendBase() {
  return String(process.env.RESEND_API_URL || "https://api.resend.com").replace(/\/+$/, "");
}

function isResendConfigured() {
  const key = resendKey();
  return /^re_[A-Za-z0-9_\-]{10,}$/.test(key) && !looksPlaceholder(key);
}

function isSmtpConfigured() {
  const host = process.env.SMTP_HOST || "";
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASSWORD || "";
  return Boolean(host && user && pass) && !looksPlaceholder(`${host}${user}${pass}`);
}

/** Resend is preferred when its API key is present; SMTP stays as the fallback. */
export function getEmailProvider() {
  if (isResendConfigured()) return "resend";
  if (isSmtpConfigured()) return "smtp";
  return null;
}

export function isEmailConfigured() {
  return getEmailProvider() !== null;
}

/** The "from" address. With Resend it must belong to a domain verified in the Resend dashboard. */
function getFromAddress() {
  const explicit = String(process.env.EMAIL_FROM || process.env.SMTP_FROM || "").trim();
  if (explicit && !/replace|your_|yourdomain|example\.com/i.test(explicit)) return explicit;
  if (getEmailProvider() === "resend") return "Chalo Omkareshwar <onboarding@resend.dev>";
  return `Chalo Omkareshwar <${process.env.SMTP_USER}>`;
}

function getTransport() {
  const port = Number(process.env.SMTP_PORT || 587);
  const key = `${process.env.SMTP_HOST}|${port}|${process.env.SMTP_USER}|${process.env.SMTP_PASSWORD}`;
  if (cachedTransport && cachedKey === key) return cachedTransport;

  cachedKey = key;
  cachedTransport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    // Port 465 is implicit TLS; everything else upgrades with STARTTLS.
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD
    },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000
  });

  return cachedTransport;
}

/** Where a customer's "Reply" lands: the support inbox, never a no-reply address. */
export function getReplyToAddress() {
  const explicit = String(process.env.SMTP_REPLY_TO || "").trim();
  if (explicit && !looksPlaceholder(explicit)) return explicit;
  const admin = String(process.env.ADMIN_ALERT_EMAIL || "").trim();
  if (admin && !looksPlaceholder(admin)) return admin;
  return process.env.SMTP_USER || "";
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Turns the plain-text message into a readable email. Links become clickable,
 * "Label: value" lines become a tidy details table, and phone numbers become tap-to-call links.
 */
function renderBodyHtml(body) {
  const lines = String(body).split("\n");
  const rows = [];
  const paragraphs = [];

  const linkify = (text) =>
    escapeHtml(text)
      .replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" style="color:#c2410c;word-break:break-all;">$1</a>')
      .replace(/(^|[\s(])(\+?\d[\d ]{8,13}\d)(?=$|[\s).,])/g, (match, lead, number) => {
        const digits = number.replace(/\s+/g, "");
        return `${lead}<a href="tel:${digits}" style="color:#c2410c;text-decoration:none;font-weight:600;">${number}</a>`;
      });

  for (const line of lines) {
    const match = line.match(/^([A-Za-z][A-Za-z '’/-]{1,28}):\s+(.+)$/);
    if (match && !/^https?$/i.test(match[1])) {
      rows.push([match[1], match[2]]);
    } else if (line.trim()) {
      paragraphs.push(line);
    }
  }

  const intro = paragraphs
    .map((line) => `<p style="margin:0 0 10px;font-size:15px;line-height:1.6;">${linkify(line)}</p>`)
    .join("");

  const table = rows.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:14px 0 4px;border:1px solid #e2e8f0;border-radius:10px;border-collapse:separate;overflow:hidden;">
        ${rows
          .map(
            ([label, value], index) => `<tr style="background:${index % 2 ? "#ffffff" : "#f8fafc"};">
              <td style="padding:9px 14px;width:34%;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#64748b;vertical-align:top;">${escapeHtml(label)}</td>
              <td style="padding:9px 14px;font-size:14px;line-height:1.5;word-break:break-word;">${linkify(value)}</td>
            </tr>`
          )
          .join("")}
      </table>`
    : "";

  return intro + table;
}

function renderHtml({ subject, body, cta }) {
  const button = cta?.url
    ? `<p style="margin:20px 0 4px;"><a href="${escapeHtml(cta.url)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#ea580c;color:#ffffff;font-weight:700;text-decoration:none;font-size:15px;">${escapeHtml(cta.label || "Open")}</a></p>`
    : "";

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f6f7f9;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
    <table role="presentation" cellpadding="0" cellspacing="0" style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;background:#0f172a;color:#ffffff;">
          <div style="font-size:18px;font-weight:700;">Chalo Omkareshwar</div>
          <div style="font-size:13px;opacity:.78;margin-top:2px;">${escapeHtml(subject)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          ${renderBodyHtml(body)}
          ${button}
        </td>
      </tr>
      <tr>
        <td style="padding:16px 24px;background:#f8fafc;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;line-height:1.5;">
          Need help? Just reply to this email and our team will get back to you.
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendWithResend({ to, subject, body, cta, replyTo }) {
  const text = cta?.url ? `${body}\n\n${cta.label || "Open"}: ${cta.url}` : body;
  const response = await fetch(`${resendBase()}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: getFromAddress(),
      to: [to],
      subject,
      text,
      html: renderHtml({ subject, body, cta }),
      ...(replyTo ? { reply_to: replyTo } : {})
    }),
    signal: AbortSignal.timeout(20000)
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    /* non-JSON error body */
  }

  if (!response.ok) {
    throw new Error(data?.message || `Resend returned HTTP ${response.status}`);
  }
  return { status: "sent", providerId: data?.id || "", provider: "resend" };
}

export async function sendEmail({ to, subject, body, cta, replyTo }) {
  if (!to) {
    return { status: "skipped", reason: "no_recipient_email" };
  }

  const provider = getEmailProvider();
  if (!provider) {
    console.info(`[email:not-configured] -> ${to} | ${subject}`);
    return {
      status: "simulated",
      reason: "email_not_configured (set RESEND_API_KEY and EMAIL_FROM)",
      provider: "none"
    };
  }

  const reply = replyTo || getReplyToAddress();

  try {
    if (provider === "resend") {
      return await sendWithResend({ to, subject, body, cta, replyTo: reply });
    }

    const info = await getTransport().sendMail({
      from: getFromAddress(),
      to,
      replyTo: reply || undefined,
      subject,
      text: cta?.url ? `${body}\n\n${cta.label || "Open"}: ${cta.url}` : body,
      html: renderHtml({ subject, body, cta })
    });

    return { status: "sent", providerId: info.messageId || "", provider: "smtp" };
  } catch (error) {
    console.error(`Email send failed for ${to} via ${provider}:`, error.message);
    return { status: "failed", reason: error.message, provider };
  }
}

/** Checks the credentials without sending anything, so a wrong key is caught early. */
export async function verifyEmailConnection() {
  const provider = getEmailProvider();
  if (!provider) {
    return { ok: false, reason: "No email provider is set up. Add RESEND_API_KEY and EMAIL_FROM to the backend .env files." };
  }

  try {
    if (provider === "resend") {
      const response = await fetch(`${resendBase()}/domains`, {
        headers: { Authorization: `Bearer ${resendKey()}` },
        signal: AbortSignal.timeout(15000)
      });
      const data = await response.json().catch(() => null);

      // A sending-only key cannot list domains; that still proves the key is valid.
      if (response.ok || data?.name === "restricted_api_key") {
        const from = getFromAddress();
        if (/@resend\.dev>?$/i.test(from)) {
          return { ok: true, provider, warning: "Using onboarding@resend.dev: Resend only delivers to your own account email until you verify a domain and set EMAIL_FROM." };
        }
        return { ok: true, provider };
      }
      return { ok: false, provider, reason: data?.message || `Resend returned HTTP ${response.status}` };
    }

    await getTransport().verify();
    return { ok: true, provider };
  } catch (error) {
    return { ok: false, provider, reason: error.message };
  }
}
