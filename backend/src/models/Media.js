import mongoose from "mongoose";

const mediaSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true, default: "image/jpeg" },
    size: { type: Number, default: 0 },
    data: { type: Buffer, required: true },
    // Private files (driver documents) are never served from the public /api/media route.
    private: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export default mongoose.models.Media || mongoose.model("Media", mediaSchema);
