import { readFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import Listing from "../models/Listing.js";
import User from "../models/User.js";
import BlogPost from "../models/BlogPost.js";
import Media from "../models/Media.js";

const currentDir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Older uploads were written to a local `uploads/` folder. Two copies exist in
 * the repository history, so both are checked before giving up on a file.
 */
const legacyUploadDirs = [
  path.resolve(currentDir, "../../../uploads"),
  path.resolve(currentDir, "../../uploads")
];

function mimeTypeFromName(fileName = "") {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".avif")) return "image/avif";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  return "image/jpeg";
}

/**
 * Pulls the bare file name out of any historical upload reference, including the
 * absolute `http://127.0.0.1:4001/uploads/...` form the admin site used to save.
 */
function extractUploadFileName(value = "") {
  const text = String(value || "").trim();
  if (!text) return "";

  if (text.startsWith("/uploads/") || text.startsWith("uploads/")) {
    return text.split("/").pop() || "";
  }

  try {
    const parsed = new URL(text);
    if (parsed.pathname.includes("/uploads/")) {
      return parsed.pathname.split("/").pop() || "";
    }
  } catch {
    return "";
  }

  return "";
}

async function readLegacyFile(fileName) {
  for (const dir of legacyUploadDirs) {
    try {
      return await readFile(path.join(dir, fileName));
    } catch {
      // try the next known location
    }
  }
  return null;
}

function parseDataUrl(value = "") {
  const match = String(value).match(/^data:([^;,]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), buffer: Buffer.from(match[2], "base64") };
}

async function storeBuffer(buffer, fileName, mimeType) {
  const media = await Media.create({
    fileName,
    mimeType,
    size: buffer.length,
    data: buffer
  });
  return `/api/media/${media._id}`;
}

/**
 * Converts one stored media reference into a database-backed `/api/media/<id>`
 * URL. Returns the original value untouched when the source bytes cannot be
 * found, so nothing is ever silently destroyed.
 */
async function convertValue(value, cache, report) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (text.startsWith("/api/media/")) return text;

  if (cache.has(text)) return cache.get(text);

  const dataUrl = parseDataUrl(text);
  if (dataUrl) {
    const url = await storeBuffer(dataUrl.buffer, "migrated-image", dataUrl.mimeType);
    cache.set(text, url);
    report.movedInlineImages += 1;
    return url;
  }

  const fileName = extractUploadFileName(text);
  if (!fileName) {
    // Remote https URLs and anything else unrecognised are left as-is.
    return text;
  }

  const buffer = await readLegacyFile(fileName);
  if (buffer) {
    const url = await storeBuffer(buffer, fileName, mimeTypeFromName(fileName));
    cache.set(text, url);
    report.movedLocalFiles += 1;
    return url;
  }

  // The file lives on whichever machine performed the original upload and is not
  // reachable from here. Normalise the hard-coded host away so the reference at
  // least resolves through the local proxy on the machine that does have it.
  const normalized = `/uploads/${fileName}`;
  if (normalized !== text) {
    cache.set(text, normalized);
    report.normalized += 1;
  }
  report.missingFiles.add(fileName);
  return normalized;
}

async function convertDocumentFields(document, fields, cache, report) {
  let changed = false;

  for (const field of fields) {
    const current = document[field];

    if (Array.isArray(current)) {
      const next = [];
      for (const item of current) {
        const converted = await convertValue(item, cache, report);
        if (converted) next.push(converted);
      }
      if (JSON.stringify(next) !== JSON.stringify(current)) {
        document[field] = next;
        changed = true;
      }
      continue;
    }

    const converted = await convertValue(current, cache, report);
    if (converted !== current) {
      document[field] = converted;
      changed = true;
    }
  }

  return changed;
}

export async function migrateLocalMediaToDatabase() {
  const cache = new Map();
  const report = {
    movedLocalFiles: 0,
    movedInlineImages: 0,
    normalized: 0,
    missingFiles: new Set(),
    documentsUpdated: 0
  };

  const targets = [
    { model: Listing, fields: ["imageUrl", "gallery"] },
    { model: BlogPost, fields: ["coverImage"] },
    { model: User, fields: ["avatar"] }
  ];

  for (const { model, fields } of targets) {
    const documents = await model.find();
    for (const document of documents) {
      const changed = await convertDocumentFields(document, fields, cache, report);
      if (changed) {
        await document.save();
        report.documentsUpdated += 1;
      }
    }
  }

  return {
    ...report,
    missingFiles: [...report.missingFiles]
  };
}
