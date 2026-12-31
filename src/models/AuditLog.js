import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema({
  action: { type: String, required: true, trim: true, index: true },
  entityType: { type: String, required: true, trim: true, index: true },
  entityId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  workId: { type: String, trim: true, uppercase: true, default: null, index: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  actorName: { type: String, required: true, trim: true },
  actorRole: { type: String, required: true, trim: true },
  ipAddress: { type: String, trim: true, default: null },
  userAgent: { type: String, trim: true, default: null },
  details: { type: mongoose.Schema.Types.Mixed, default: null },
  isDemoData: { type: Boolean, required: true, default: false }
}, { timestamps: true });

auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });

export default mongoose.model("AuditLog", auditLogSchema);
