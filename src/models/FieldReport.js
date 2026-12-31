import mongoose from "mongoose";

const photoSchema = new mongoose.Schema({
  originalName: { type: String, trim: true, required: true },
  storedName: { type: String, trim: true, required: true },
  mimeType: { type: String, trim: true, required: true },
  sizeBytes: { type: Number, required: true, min: 1 },
  sha256: { type: String, trim: true, required: true },
  capturedAt: { type: Date, required: true }
}, { _id: true });

const fieldReportSchema = new mongoose.Schema({
  reportReference: { type: String, required: true, unique: true, uppercase: true, trim: true },
  work: { type: mongoose.Schema.Types.ObjectId, ref: "Work", required: true, index: true },
  workId: { type: String, required: true, index: true, uppercase: true, trim: true },
  habitationId: { type: mongoose.Schema.Types.ObjectId, ref: "Habitation", required: true, index: true },
  mandal: { type: String, required: true, trim: true, index: true },
  gramPanchayat: { type: String, required: true, trim: true },
  habitation: { type: String, required: true, trim: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  submittedByName: { type: String, required: true, trim: true },
  submittedAt: { type: Date, required: true, default: Date.now },
  visitDate: { type: Date, required: true },
  location: {
    type: { type: String, enum: ["Point"], required: true, default: "Point" },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator(value) {
          return value.length === 2 &&
            value[0] >= -180 && value[0] <= 180 &&
            value[1] >= -90 && value[1] <= 90;
        },
        message: "Coordinates must contain valid [longitude, latitude]"
      }
    },
    accuracyMetres: { type: Number, min: 0, default: null }
  },
  physicalProgress: { type: Number, required: true, min: 0, max: 100 },
  workStatus: {
    type: String,
    required: true,
    enum: ["planned", "in_progress", "delayed", "stopped", "completed", "on_hold"]
  },
  issues: { type: String, trim: true, default: null, maxlength: 5000 },
  remarks: { type: String, trim: true, required: true, maxlength: 5000 },
  photos: { type: [photoSchema], validate: (value) => value.length >= 1 && value.length <= 6 },
  reviewStatus: {
    type: String,
    enum: ["submitted", "under_review", "approved", "returned", "reinspection"],
    default: "submitted",
    index: true
  },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reviewComments: { type: String, trim: true, maxlength: 5000, default: null },
  reviewedAt: { type: Date, default: null },
  isDemoData: { type: Boolean, required: true, default: false }
}, { timestamps: true });

fieldReportSchema.index({ location: "2dsphere" });
fieldReportSchema.index({ workId: 1, submittedBy: 1, visitDate: 1 });

export default mongoose.model("FieldReport", fieldReportSchema);
