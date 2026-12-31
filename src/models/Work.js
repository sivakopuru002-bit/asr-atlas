import mongoose from "mongoose";

const officerSchema = new mongoose.Schema({
  name: { type: String, trim: true, default: null },
  designation: { type: String, trim: true, default: null },
  phone: { type: String, trim: true, default: null },
  email: { type: String, trim: true, lowercase: true, default: null }
}, { _id: false });

const contractorSchema = new mongoose.Schema({
  name: { type: String, trim: true, required: true, default: "Test contractor - not official" },
  registrationNumber: { type: String, trim: true, default: null },
  phone: { type: String, trim: true, default: null }
}, { _id: false });

const workSchema = new mongoose.Schema({
  workId: { type: String, required: true, unique: true, uppercase: true, trim: true },
  isTestData: { type: Boolean, required: true, default: true },
  officialWorkName: { type: String, required: true, trim: true },
  department: { type: String, required: true, trim: true },
  assetType: { type: String, required: true, trim: true },
  mandal: { type: String, required: true, trim: true, index: true },
  gramPanchayat: { type: String, required: true, trim: true, index: true },
  habitation: { type: String, required: true, trim: true, index: true },
  habitationId: { type: mongoose.Schema.Types.ObjectId, ref: "Habitation", required: true, index: true },
  location: {
    type: { type: String, enum: ["Point"], default: "Point" },
    coordinates: {
      type: [Number],
      validate: {
        validator(value) {
          return value.length === 2 &&
            value[0] >= -180 && value[0] <= 180 &&
            value[1] >= -90 && value[1] <= 90;
        },
        message: "Coordinates must contain valid [longitude, latitude]"
      }
    }
  },
  grant: { type: String, trim: true, default: null },
  scheme: { type: String, trim: true, default: null },
  financialYear: { type: String, trim: true, default: null },
  sanctionReference: { type: String, trim: true, default: null },
  approvedCost: { type: Number, min: 0, default: null },
  contractor: contractorSchema,
  responsibleOfficers: {
    engineeringAssistant: { type: officerSchema, default: () => ({}) },
    ae: { type: officerSchema, default: () => ({}) },
    aee: { type: officerSchema, default: () => ({}) },
    dee: { type: officerSchema, default: () => ({}) },
    ee: { type: officerSchema, default: () => ({}) }
  },
  startDate: { type: Date, default: null },
  targetDate: { type: Date, default: null },
  approvedExtension: { type: String, trim: true, default: null },
  physicalProgress: { type: Number, min: 0, max: 100, default: 0 },
  handoverStatus: {
    type: String,
    enum: ["not_started", "in_progress", "pending_handover", "handed_over"],
    default: "not_started"
  },
  status: {
    type: String,
    enum: ["planned", "in_progress", "delayed", "stopped", "completed", "on_hold"],
    default: "planned",
    index: true
  },
  stoppageReason: { type: String, trim: true, default: null },
  responsibleOfficer: { type: String, trim: true, default: null },
  nextActionDeadline: { type: Date, default: null },
  notes: { type: String, trim: true, default: null }
}, { timestamps: true });

workSchema.index({ location: "2dsphere" }, { sparse: true });
workSchema.index({ status: 1, mandal: 1, workId: 1 });

export default mongoose.model("Work", workSchema);
