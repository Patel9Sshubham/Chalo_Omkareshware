import { notify } from "./notify.js";
import { getAdminEmail } from "./messaging.js";

/**
 * Error alerts for the team. A real server error (HTTP 5xx, crash, unhandled
 * rejection) is emailed to ADMIN_ALERT_EMAIL. The same error is sent at most once
 * every ten minutes, and never more than 20 alerts per hour, so a failing
 * dependency cannot flood the inbox.
 */
const lastSent = new Map();
let windowStart = Date.now();
let sentInWindow = 0;

const SAME_ERROR_GAP_MS = 10 * 60 * 1000;
const MAX_PER_HOUR = 20;

function signature(err, service) {
  const firstFrame = String(err?.stack || "").split("\n")[1] || "";
  return `${service}|${String(err?.message || err).slice(0, 120)}|${firstFrame.trim().slice(0, 100)}`;
}

export async function reportServerError(err, req, service = "backend") {
  try {
    const to = getAdminEmail();
    if (!to) return;

    const now = Date.now();
    if (now - windowStart > 60 * 60 * 1000) {
      windowStart = now;
      sentInWindow = 0;
    }
    if (sentInWindow >= MAX_PER_HOUR) return;

    const key = signature(err, service);
    if (now - (lastSent.get(key) || 0) < SAME_ERROR_GAP_MS) return;
    lastSent.set(key, now);
    sentInWindow += 1;

    const where = req ? `${req.method} ${req.originalUrl}` : "outside a request";
    await notify({
      audience: "admin",
      event: "server_error",
      email: to,
      subject: `[Chalo Omkareshwar] ${service} error: ${String(err?.message || err).slice(0, 80)}`,
      body:
        `A server error happened and needs a look.\n` +
        `Service: ${service}\n` +
        `Where: ${where}\n` +
        `Time: ${new Date().toISOString()}\n` +
        `Error: ${String(err?.message || err).slice(0, 300)}\n` +
        `Details: ${String(err?.stack || "").split("\n").slice(1, 4).join(" | ").slice(0, 400)}`
    });
  } catch (reportError) {
    console.error("Could not send the error alert:", reportError.message);
  }
}

/** Crashes are reported before the process exits, so the container restarts cleanly. */
export function installProcessHandlers(service) {
  process.on("unhandledRejection", (error) => {
    console.error("Unhandled rejection:", error);
    reportServerError(error instanceof Error ? error : new Error(String(error)), null, service);
  });

  process.on("uncaughtException", async (error) => {
    console.error("Uncaught exception:", error);
    await Promise.race([reportServerError(error, null, service), new Promise((resolve) => setTimeout(resolve, 4000))]);
    process.exit(1);
  });
}
