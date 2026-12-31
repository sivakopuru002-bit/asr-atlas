import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  employeeId: { type: String, required: true, unique: true, uppercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: {
    type: String,
    required: true,
    enum: ["district_administrator", "engineering_assistant", "ae", "aee", "dee", "ee", "data_administrator", "admin"],
    index: true
  },
  assignedMandals: [{ type: String, trim: true }],
  active: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model("User", userSchema);
