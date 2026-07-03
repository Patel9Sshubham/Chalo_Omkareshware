import Listing from "../models/Listing.js";

function slugify(value = "") {
  return value
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function normalizeMediaValue(value = "") {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^(https?:|data:|blob:)/i.test(text)) return text;
  if (text.startsWith("/images/")) return "";
  return text;
}

function normalizeListingPayload(body = {}) {
  const rawGallery = Array.isArray(body.gallery)
    ? body.gallery.map((item) => normalizeMediaValue(item)).filter(Boolean)
    : [];
  const imageUrl = normalizeMediaValue(body.imageUrl) || rawGallery.find((item) => /\/uploads\//i.test(item)) || rawGallery[0] || "";
  const gallery = [
    imageUrl,
    ...rawGallery.filter((item) => item !== imageUrl && !/^\/images\//i.test(item))
  ].filter(Boolean);

  return {
    ...body,
    imageUrl,
    gallery
  };
}

export async function getListings(req, res) {
  const listings = await Listing.find().sort({ featured: -1, createdAt: -1 });
  res.json({ listings });
}

export async function createListing(req, res) {
  const payload = {
    ...normalizeListingPayload(req.body),
    slug: req.body.slug || slugify(req.body.name)
  };
  const listing = await Listing.create(payload);
  res.status(201).json({ listing });
}

export async function updateListing(req, res) {
  const updates = {
    ...normalizeListingPayload(req.body)
  };
  if (req.body.name && !req.body.slug) {
    updates.slug = slugify(req.body.name);
  }
  const listing = await Listing.findByIdAndUpdate(req.params.id, updates, { new: true });
  if (!listing) {
    return res.status(404).json({ message: "Listing not found." });
  }
  res.json({ listing });
}

export async function deleteListing(req, res) {
  const listing = await Listing.findByIdAndDelete(req.params.id);
  if (!listing) {
    return res.status(404).json({ message: "Listing not found." });
  }
  res.json({ success: true });
}
