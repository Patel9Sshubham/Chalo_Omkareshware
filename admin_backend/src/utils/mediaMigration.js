import { readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import Listing from "../models/Listing.js";
import User from "../models/User.js";
import BlogPost from "../models/BlogPost.js";

const uploadsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../uploads");

function getMimeTypeFromName(fileName = "") {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/jpeg";
}

function extractUploadFileName(value = "") {
  const text = String(value || "").trim();
  if (!text) return "";

  if (text.startsWith("/uploads/")) {
    return text.split("/").pop() || "";
  }

  try {
    const parsed = new URL(text);
    if (parsed.pathname.startsWith("/uploads/")) {
      return parsed.pathname.split("/").pop() || "";
    }
  } catch {
    return "";
  }

  return "";
}

async function fileToDataUrl(fileName) {
  if (!fileName) return "";

  const filePath = path.join(uploadsDir, fileName);
  try {
    const buffer = await readFile(filePath);
    const mimeType = getMimeTypeFromName(fileName);
    return `data:${mimeType};base64,${buffer.toString("base64")}`;
  } catch {
    return "";
  }
}

async function convertValue(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^(https?:|data:|blob:)/i.test(text)) return text;

  const fileName = extractUploadFileName(text);
  if (!fileName) return text.startsWith("/images/") ? "" : text;

  const dataUrl = await fileToDataUrl(fileName);
  return dataUrl || text;
}

async function convertMediaFields(document, fields = []) {
  let changed = false;

  for (const field of fields) {
    const current = document[field];
    if (Array.isArray(current)) {
      const next = [];
      for (const item of current) {
        const converted = await convertValue(item);
        if (converted) next.push(converted);
      }
      if (JSON.stringify(next) !== JSON.stringify(current)) {
        document[field] = next;
        changed = true;
      }
      continue;
    }

    const converted = await convertValue(current);
    if (converted !== current) {
      document[field] = converted;
      changed = true;
    }
  }

  return changed;
}

export async function migrateStoredMediaToDataUrls() {
  const listingDocs = await Listing.find();
  for (const listing of listingDocs) {
    const changed = await convertMediaFields(listing, ["imageUrl", "gallery"]);
    if (changed) {
      await listing.save();
    }
  }

  const userDocs = await User.find({ avatar: { $regex: "^/?uploads/", $options: "i" } });
  for (const user of userDocs) {
    const converted = await convertValue(user.avatar);
    if (converted && converted !== user.avatar) {
      user.avatar = converted;
      await user.save();
    }
  }

  const blogDocs = await BlogPost.find({ coverImage: { $regex: "^/?uploads/", $options: "i" } });
  for (const blog of blogDocs) {
    const converted = await convertValue(blog.coverImage);
    if (converted && converted !== blog.coverImage) {
      blog.coverImage = converted;
      await blog.save();
    }
  }
}
