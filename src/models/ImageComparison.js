import mongoose from "mongoose";

const regionSchema = new mongoose.Schema({
  x: { type: Number, min: 0, required: true },
  y: { type: Number, min: 0, required: true },
  width: { type: Number, min: 0, required: true },
  height: { type: Number, min: 0, required: true },
  areaPercent: { type: Number, min: 0, max: 100, required: true }
}, { _id: false });

const aiReportSchema = new mongoose.Schema({
  observations: [{ type: String, trim: true, maxlength: 500 }],
  confidence: { type: Number, required: true, min: 0, max: 1 },
  limitations: [{ type: String, trim: true, maxlength: 500 }],
  method: { type: String, required: true, trim: true }
}, { _id: false });

const imageComparisonSchema = new mongoose.Schema({
  work: { type: mongoose.Schema.Types.ObjectId, ref: "Work", required: true, index: true },
  workId: { type: String, required: true, index: true, uppercase: true, trim: true },
  previousReport: { type: mongoose.Schema.Types.ObjectId, ref: "FieldReport", default: null },
  currentReport: { type: mongoose.Schema.Types.ObjectId, ref: "FieldReport", default: null },
  previousEvidence: { type: mongoose.Schema.Types.ObjectId, ref: "ImageEvidence", default: null },
  currentEvidence: { type: mongoose.Schema.Types.ObjectId, ref: "ImageEvidence", default: null },
  previousPhotoId: { type: mongoose.Schema.Types.ObjectId, default: null },
  currentPhotoId: { type: mongoose.Schema.Types.ObjectId, default: null },
  previousPhotoPath: { type: String, required: true },
  currentPhotoPath: { type: String, required: true },
  diffImagePath: { type: String, default: null },
  changePercent: { type: Number, required: true, min: 0, max: 100 },
  changedAreaCount: { type: Number, required: true, min: 0 },
  regions: { type: [regionSchema], default: [] },
  alignment: {
    method: { type: String, enum: ["orb", "ecc", "none"], default: "none" },
    good: { type: Boolean, default: false },
    inlierRatio: { type: Number, min: 0, max: 1, default: 0 }
  },
  aiReport: { type: aiReportSchema, required: true },
  reviewStatus: {
    type: String,
    enum: ["pending_review", "reviewed", "needs_recheck"],
    default: "pending_review",
    index: true
  },
  officerDecision: {
    type: String,
    enum: ["not_decided", "verified_change", "uncertain", "no_visible_change"],
    default: "not_decided"
  },
  officerComments: { type: String, trim: true, maxlength: 5000, default: null },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
  isDemoData: { type: Boolean, required: true, default: false },
  comparisonDate: { type: Date, required: true, default: Date.now, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true }
}, { timestamps: true });

imageComparisonSchema.index(
  { workId: 1, previousPhotoId: 1, currentPhotoId: 1 },
  { unique: true }
);
imageComparisonSchema.index(
  { workId: 1, previousEvidence: 1, currentEvidence: 1 },
  { unique: true, sparse: true }
);

export default mongoose.model("ImageComparison", imageComparisonSchema);
