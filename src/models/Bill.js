import mongoose from "mongoose";

const billSchema = new mongoose.Schema({
  work: { type: mongoose.Schema.Types.ObjectId, ref: "Work", required: true, index: true },
  workId: { type: String, required: true, index: true, trim: true, uppercase: true },
  billNumber: { type: String, required: true, trim: true },
  billDate: { type: Date, required: true },
  claimedAmount: { type: Number, required: true, min: 0 },
  certifiedAmount: { type: Number, required: true, min: 0 },
  netAmountPassed: { type: Number, required: true, min: 0 },
  paidAmount: { type: Number, required: true, min: 0 },
  paymentStatus: {
    type: String,
    enum: ["pending", "partially_paid", "paid"],
    default: "pending"
  },
  remarks: { type: String, trim: true, default: null }
}, { timestamps: true });

billSchema.virtual("pendingAmount").get(function () {
  return Math.max(0, this.netAmountPassed - this.paidAmount);
});
billSchema.set("toJSON", { virtuals: true });
billSchema.set("toObject", { virtuals: true });
billSchema.index({ workId: 1, billNumber: 1 }, { unique: true });

export default mongoose.model("Bill", billSchema);
