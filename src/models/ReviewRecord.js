import mongoose from "mongoose";

const reviewRecordSchema = new mongoose.Schema({
  subjectType: {
    type: String,
    enum: ["field_report", "image_evidence", "image_comparison", "work"],
    required: true,
    index: true
  },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  workId: { type: String, trim: true, uppercase: true, index: true, default: null },
  action: {
    type: String,
    enum: ["approved", "returned", "reinspection", "under_review", "verified_change", "uncertain", "no_visible_change"],
    required: true,
    index: true
  },
  comments: { type: String, trim: true, maxlength: 5000, default: null },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  reviewedByName: { type: String, required: true, trim: true },
  reviewedRole: { type: String, required: true, trim: true },
  isDemoData: { type: Boolean, required: true, default: false }
}, { timestamps: true });

reviewRecordSchema.index({ subjectType: 1, subjectId: 1, createdAt: -1 });

export default mongoose.model("ReviewRecord", reviewRecordSchema);
