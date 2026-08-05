import Media from "../models/Media.js";

const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES || 8 * 1024 * 1024);

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/svg+xml"
]);

function parseDataUrl(dataUrl = "") {
  const match = String(dataUrl).match(/^data:([^;,]+);base64,(.+)$/);
  if (!match) {
    const error = new Error("Invalid image payload. Please upload a valid image file.");
    error.statusCode = 400;
    throw error;
  }

  return {
    mimeType: match[1].toLowerCase(),
    base64Data: match[2]
  };
}

function safeFileName(filename = "upload", mimeType = "") {
  const extension =
    {
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/avif": "avif",
      "image/svg+xml": "svg"
    }[mimeType] || "jpg";

  const base =
    String(filename)
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-z0-9_-]/gi, "-")
      .replace(/-+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "upload";

  return `${base}.${extension}`;
}

/**
 * Images are stored inside MongoDB instead of the local disk. The user site and
 * the admin site run as separate processes (often on separate machines) while
 * sharing one database, so anything written to a local `uploads/` folder is
 * invisible to everyone else. Keeping the bytes in the shared database is what
 * makes an uploaded image visible on the user website.
 */
export async function uploadImage(req, res) {
  const { dataUrl, filename = "upload" } = req.body;

  if (!dataUrl) {
    return res.status(400).json({ message: "Image data is required." });
  }

  const { mimeType, base64Data } = parseDataUrl(dataUrl);

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ message: `Unsupported image type: ${mimeType}` });
  }

  const buffer = Buffer.from(base64Data, "base64");

  if (!buffer.length) {
    return res.status(400).json({ message: "Uploaded image is empty." });
  }

  if (buffer.length > MAX_UPLOAD_BYTES) {
    return res.status(413).json({
      message: `Image is too large. Maximum allowed size is ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`
    });
  }

  const media = await Media.create({
    fileName: safeFileName(filename, mimeType),
    mimeType,
    size: buffer.length,
    data: buffer
  });

  const url = `/api/media/${media._id}`;

  res.status(201).json({
    id: String(media._id),
    url,
    fileName: media.fileName,
    mimeType: media.mimeType,
    size: media.size
  });
}
