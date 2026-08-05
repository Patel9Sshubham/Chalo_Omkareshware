import nodemailer from "nodemailer";

let cachedTransport;

function looksPlaceholder(value = "") {
  return /replace|your_|example\.com|<.*>/i.test(String(value));
}

export function isEmailConfigured() {
  const host = process.env.SMTP_HOST || "";
  const user = process.env.SMTP_USER || "";
  const pass = process.env.SMTP_PASSWORD || "";
  return Boolean(host && user && pass) && !looksPlaceholder(`${host}${user}${pass}`);
}

function getTransport() {
  if (cachedTransport) return cachedTransport;

  const port = Number(process.env.SMTP_PORT || 587);

  cachedTransport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    // Port 465 is implicit TLS; everything else upgrades with STARTTLS.
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD
    }
  });

  return cachedTransport;
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Turns the plain-text message into a readable email. Links are made clickable
 * because most of these messages carry a Google Maps URL that the recipient is
 * expected to open.
 */
function renderHtml({ subject, body }) {
  const linkified = escapeHtml(body).replace(
    /(https?:\/\/[^\s]+)/g,
    '<a href="$1" style="color:#c2410c;word-break:break-all;">$1</a>'
  );

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f6f7f9;font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;">
    <table role="presentation" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;background:#0f172a;color:#ffffff;">
          <div style="font-size:18px;font-weight:700;">Chalo Omkareshwar</div>
          <div style="font-size:13px;opacity:.75;">${escapeHtml(subject)}</div>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <pre style="margin:0;font-family:inherit;font-size:15px;line-height:1.65;white-space:pre-wrap;">${linkified}</pre>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 24px;background:#f8fafc;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;">
          This is an automated message from Chalo Omkareshwar.
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendEmail({ to, subject, body }) {
  if (!to) {
    return { status: "skipped", reason: "no_recipient_email" };
  }

  if (!isEmailConfigured()) {
    console.info(`[email:simulated] -> ${to} | ${subject}\n${body}\n`);
    return { status: "simulated", reason: "missing_smtp_credentials", provider: "smtp" };
  }

  try {
    const info = await getTransport().sendMail({
      from: process.env.SMTP_FROM || `Chalo Omkareshwar <${process.env.SMTP_USER}>`,
      to,
      subject,
      text: body,
      html: renderHtml({ subject, body })
    });

    return { status: "sent", providerId: info.messageId || "", provider: "smtp" };
  } catch (error) {
    console.error(`Email send failed for ${to}:`, error.message);
    return { status: "failed", reason: error.message, provider: "smtp" };
  }
}
