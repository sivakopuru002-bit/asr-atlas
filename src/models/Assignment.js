import mongoose from "mongoose";

const assignmentSchema = new mongoose.Schema({
  work: { type: mongoose.Schema.Types.ObjectId, ref: "Work", required: true, index: true },
  workId: { type: String, required: true, index: true, trim: true, uppercase: true },
  officerName: { type: String, required: true, trim: true },
  designation: { type: String, required: true, trim: true },
  role: {
    type: String,
    required: true,
    enum: ["Engineering Assistant", "AE", "AEE", "DEE", "EE"]
  },
  assignedFrom: { type: Date, required: true },
  assignedTo: { type: Date, default: null },
  active: { type: Boolean, default: true },
  responsibility: { type: String, trim: true, default: null }
}, { timestamps: true });

assignmentSchema.index({ workId: 1, role: 1, active: 1 });

export default mongoose.model("Assignment", assignmentSchema);
