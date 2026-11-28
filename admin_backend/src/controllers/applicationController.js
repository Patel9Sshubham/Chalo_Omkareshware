import mongoose from "mongoose";
import Media from "../models/Media.js";
import Driver from "../models/Driver.js";
import Listing from "../models/Listing.js";
import BusinessApplication from "../models/BusinessApplication.js";
import { getAppUrl } from "../utils/messaging.js";
import { notify } from "../utils/notify.js";

function slugify(value = "") {
  return String(value).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Opens a private driver document. Only a signed-in admin reaches this route. */
export async function getPrivateMedia(req, res) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return res.status(404).json({ message: "File not found." });
  const media = await Media.findById(req.params.id).lean();
  if (!media?.data || !media.private) return res.status(404).json({ message: "File not found." });

  const buffer = media.data.buffer ? Buffer.from(media.data.buffer) : Buffer.from(media.data);
  res.set("Content-Type", media.mimeType);
  res.set("Content-Length", String(buffer.length));
  res.set("Cache-Control", "private, no-store");
  res.set("Content-Disposition", `inline; filename="${media.fileName.replace(/"/g, "")}"`);
  res.send(buffer);
}

export async function listApplications(_req, res) {
  const applications = await BusinessApplication.find().sort({ createdAt: -1 }).limit(200);
  res.json({ applications });
}

export async function approveApplication(req, res) {
  const application = await BusinessApplication.findById(req.params.id);
  if (!application) return res.status(404).json({ message: "Application not found." });
  if (application.status !== "pending") return res.status(409).json({ message: "This application was already reviewed." });

  let slug = slugify(application.businessName);
  if (await Listing.exists({ slug })) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;

  const listing = await Listing.create({
    type: application.businessType,
    name: application.businessName,
    slug,
    category: application.businessType === "restaurant" ? "family" : "standard",
    location: application.area || "Omkareshwar",
    address: application.address,
    description: application.description.slice(0, 160),
    longDescription: application.description,
    price: application.startingPrice,
    contactNumber: application.phone,
    whatsappNumber: application.phone,
    mapsLocation: application.mapsLink,
    website: application.website,
    featured: false
  });

  application.status = "approved";
  application.listing = listing._id;
  application.reviewNote = String(req.body?.note || "").slice(0, 400);
  await application.save();

  const section = { hotel: "hotels", dharamshala: "dharamshalas", restaurant: "restaurants" }[application.businessType];
  await notify({
    audience: "user",
    event: "business_application_approved",
    email: application.email,
    subject: `You are listed on Chalo Omkareshwar - ${application.businessName}`,
    cta: { label: "See your listing", url: `${getAppUrl()}/${section}/${listing.slug}` },
    body:
      `Good news, ${application.ownerName}! ${application.businessName} is now listed on Chalo Omkareshwar.\n` +
      `Our team may add photos and details soon. Reply to this email to correct anything or send photos.`
  });

  res.json({ application, listing });
}

export async function rejectApplication(req, res) {
  const reason = String(req.body?.reason || "").trim().slice(0, 400);
  if (!reason) return res.status(400).json({ message: "Write a short reason so the applicant knows what to fix." });

  const application = await BusinessApplication.findById(req.params.id);
  if (!application) return res.status(404).json({ message: "Application not found." });
  if (application.status !== "pending") return res.status(409).json({ message: "This application was already reviewed." });

  application.status = "rejected";
  application.reviewNote = reason;
  await application.save();

  await notify({
    audience: "user",
    event: "business_application_rejected",
    email: application.email,
    subject: `About your application - ${application.businessName}`,
    body:
      `Hello ${application.ownerName}, we could not list ${application.businessName} at this time.\n` +
      `Reason: ${reason}\n` +
      `You are welcome to apply again after fixing this, or reply to this email with questions.`
  });

  res.json({ application });
}
