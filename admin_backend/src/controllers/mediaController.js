import mongoose from "mongoose";
import Media from "../models/Media.js";

export async function serveMedia(req, res) {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ message: "Media not found." });
  }

  const media = await Media.findById(id).lean();
  if (!media || !media.data || media.private) {
    return res.status(404).json({ message: "Media not found." });
  }

  const buffer = media.data.buffer ? Buffer.from(media.data.buffer) : Buffer.from(media.data);

  res.set("Content-Type", media.mimeType || "image/jpeg");
  res.set("Content-Length", String(buffer.length));
  res.set("Cache-Control", "public, max-age=31536000, immutable");
  res.send(buffer);
}
