import mongoose from "mongoose";

const approvalHistorySchema = new mongoose.Schema({
  action: { type: String, enum: ["approved", "returned", "pending"], required: true },
  by: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  at: { type: Date, required: true, default: Date.now },
  comments: { type: String, trim: true, maxlength: 2000, default: null }
}, { _id: true });

const imageEvidenceSchema = new mongoose.Schema({
  work: { type: mongoose.Schema.Types.ObjectId, ref: "Work", required: true, index: true },
  workId: { type: String, required: true, uppercase: true, trim: true, index: true },
  imageUrl: { type: String, required: true, trim: true },
  storageReference: { type: String, required: true, trim: true },
  imageType: { type: String, enum: ["previous", "current"], required: true, index: true },
  approvalStatus: {
    type: String,
    enum: ["pending", "approved", "returned"],
    required: true,
    default: "pending",
    index: true
  },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  uploadedByName: { type: String, required: true, trim: true },
  uploadedAt: { type: Date, required: true, default: Date.now },
  description: { type: String, trim: true, maxlength: 2000, default: null },
  isDemoData: { type: Boolean, required: true, default: false },
  originalName: { type: String, trim: true, required: true },
  mimeType: { type: String, required: true, enum: ["image/jpeg", "image/png", "image/webp"] },
  sizeBytes: { type: Number, required: true, min: 1, max: 8 * 1024 * 1024 },
  sha256: { type: String, required: true, trim: true },
  approvalHistory: { type: [approvalHistorySchema], default: [] }
}, { timestamps: true });

imageEvidenceSchema.index({ workId: 1, imageType: 1, approvalStatus: 1 });
imageEvidenceSchema.index({ workId: 1, sha256: 1 });

export default mongoose.model("ImageEvidence", imageEvidenceSchema);
