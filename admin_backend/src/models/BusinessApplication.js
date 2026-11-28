import mongoose from "mongoose";

/** A hotel, dharamshala or restaurant asking to be listed. The admin reviews it before anything goes live. */
const businessApplicationSchema = new mongoose.Schema(
  {
    businessName: { type: String, required: true, trim: true },
    businessType: { type: String, required: true, enum: ["hotel", "dharamshala", "restaurant"] },
    ownerName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    address: { type: String, required: true, trim: true },
    area: { type: String, default: "", trim: true },
    description: { type: String, default: "" },
    startingPrice: { type: Number, default: 0 },
    mapsLink: { type: String, default: "" },
    website: { type: String, default: "" },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    reviewNote: { type: String, default: "" },
    listing: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", default: null }
  },
  { timestamps: true }
);

export default mongoose.models.BusinessApplication || mongoose.model("BusinessApplication", businessApplicationSchema);
