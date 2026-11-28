import Media from "../models/Media.js";
import BusinessApplication from "../models/BusinessApplication.js";
import Notification from "../models/Notification.js";
import { getAdminEmail, getAdminWhatsAppNumber, getAppUrl } from "../utils/messaging.js";
import { notifyAll } from "../utils/notify.js";

const MAX_DOC_BYTES = Number(process.env.MAX_DRIVER_DOC_BYTES || 3 * 1024 * 1024);

// The file's real type is checked from its first bytes, not from the name or the type the browser claims.
const SIGNATURES = {
  "image/jpeg": [[0xff, 0xd8, 0xff]],
  "image/png": [[0x89, 0x50, 0x4e, 0x47]],
  "image/webp": [[0x52, 0x49, 0x46, 0x46]],
  "application/pdf": [[0x25, 0x50, 0x44, 0x46]]
};

function detectType(buffer) {
  for (const [type, patterns] of Object.entries(SIGNATURES)) {
    if (patterns.some((bytes) => bytes.every((byte, index) => buffer[index] === byte))) return type;
  }
  return null;
}

/**
 * Driver documents (licence, RC book, photo...). These are private: the file is stored
 * in the database but is never served from the public /api/media route; only a
 * signed-in admin can open it.
 */
export async function uploadDriverDocument(req, res) {
  const match = String(req.body?.dataUrl || "").match(/^data:([^;,]+);base64,(.+)$/);
  if (!match) {
    return res.status(400).json({ message: "Please choose a photo (JPG, PNG, WebP) or a PDF file." });
  }

  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length) return res.status(400).json({ message: "That file is empty." });
  if (buffer.length > MAX_DOC_BYTES) {
    return res.status(413).json({ message: `File is too large. Maximum size is ${Math.round(MAX_DOC_BYTES / (1024 * 1024))} MB.` });
  }

  const type = detectType(buffer);
  if (!type) {
    return res.status(400).json({ message: "Only JPG, PNG, WebP or PDF files are accepted." });
  }

  const safeName = String(req.body?.filename || "document").replace(/[^a-z0-9._-]/gi, "-").slice(0, 60) || "document";
  const media = await Media.create({ fileName: safeName, mimeType: type, size: buffer.length, data: buffer, private: true });

  res.status(201).json({ url: `/api/private-media/${media._id}`, fileName: safeName, mimeType: type, size: buffer.length });
}

const clean = (value, max) => String(value ?? "").trim().slice(0, max);

/** "List your business": saved for review, the admin is told, the applicant gets a receipt. */
export async function submitBusinessApplication(req, res) {
  const body = req.body || {};
  const data = {
    businessName: clean(body.businessName, 120),
    businessType: clean(body.businessType, 20),
    ownerName: clean(body.ownerName, 100),
    phone: clean(body.phone, 30),
    email: clean(body.email, 160).toLowerCase(),
    address: clean(body.address, 300),
    area: clean(body.area, 120),
    description: clean(body.description, 1500),
    startingPrice: Math.max(0, Number(body.startingPrice) || 0),
    mapsLink: clean(body.mapsLink, 500),
    website: clean(body.website, 200)
  };

  if (!data.businessName || !data.ownerName || !data.phone || !data.email || !data.address) {
    return res.status(400).json({ message: "Business name, your name, phone, email and address are required." });
  }
  if (!["hotel", "dharamshala", "restaurant"].includes(data.businessType)) {
    return res.status(400).json({ message: "Choose hotel, dharamshala or restaurant." });
  }
  if (!/^\S+@\S+\.\S+$/.test(data.email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (data.phone.replace(/\D/g, "").length < 10) {
    return res.status(400).json({ message: "Enter a valid phone number." });
  }

  const duplicate = await BusinessApplication.findOne({
    businessName: new RegExp(`^${data.businessName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    status: "pending"
  });
  if (duplicate) {
    return res.status(409).json({ message: "We already have an application for this business under review." });
  }

  const application = await BusinessApplication.create(data);

  await Notification.create({
    audience: "admin",
    type: "business_application",
    title: "New business application",
    message: `${data.businessName} (${data.businessType}) applied to be listed.`
  });

  await notifyAll([
    {
      audience: "admin",
      event: "business_application",
      phone: getAdminWhatsAppNumber(),
      email: getAdminEmail(),
      replyTo: data.email,
      subject: `New business application - ${data.businessName}`,
      body:
        `A business wants to be listed.\n` +
        `Business: ${data.businessName}\n` +
        `Type: ${data.businessType}\n` +
        `Owner: ${data.ownerName}\n` +
        `Phone: ${data.phone}\n` +
        `Email: ${data.email}\n` +
        `Address: ${data.address}\n` +
        `Review it in the admin panel under Business Applications.`
    },
    {
      audience: "user",
      event: "business_application_received",
      email: data.email,
      subject: "We received your application - Chalo Omkareshwar",
      cta: { label: "Visit our website", url: getAppUrl() },
      body:
        `Thank you, ${data.ownerName}! We received the application for ${data.businessName}.\n` +
        `Our team will review it and email you the result. This usually takes a few working days.\n` +
        `Reply to this email if you want to add more details or photos.`
    }
  ]);

  res.status(201).json({ success: true, message: "Application received. We will email you after reviewing it.", id: application._id });
}
