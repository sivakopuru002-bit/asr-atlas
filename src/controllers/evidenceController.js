import crypto from "crypto";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import multer from "multer";
import Work from "../models/Work.js";
import ImageEvidence from "../models/ImageEvidence.js";
import ReviewRecord from "../models/ReviewRecord.js";
import AuditLog from "../models/AuditLog.js";

export const evidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 8 * 1024 * 1024 }
});

const evidenceDirectory = path.resolve("private/evidence");
fs.mkdirSync(evidenceDirectory, { recursive: true });

export async function getEvidence(req, res, next) {
  try {
    const workId = String(req.params.workId || "").trim().toUpperCase();
    const work = await Work.findOne({ workId }).lean();
    if (!work) return res.status(404).json({ message: "Work not found", previous: [], current: [] });

    const evidence = await ImageEvidence.find({
      workId,
      approvalStatus: "approved"
    }).sort({ uploadedAt: 1 }).lean();

    res.json({
      workId,
      workName: work.officialWorkName,
      mandal: work.mandal,
      habitation: work.habitation,
      previous: evidence.filter((item) => item.imageType === "previous"),
      current: evidence.filter((item) => item.imageType === "current")
    });
  } catch (error) {
    next(error);
  }
}

export async function uploadEvidence(req, res, next) {
  try {
    const workId = String(req.body.workId || "").trim().toUpperCase();
    const imageType = String(req.body.imageType || "").trim().toLowerCase();
    if (!workId) return res.status(400).json({ message: "workId is required" });
    if (!["previous", "current"].includes(imageType)) {
      return res.status(400).json({ message: "imageType must be previous or current" });
    }
    if (!req.file) return res.status(400).json({ message: "Image file is required" });

    const work = await Work.findOne({ workId }).lean();
    if (!work) return res.status(404).json({ message: "Work not found" });

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(req.file.mimetype)) {
      return res.status(400).json({ message: "Only JPEG, PNG or WebP images are allowed" });
    }
    if (req.file.size > 8 * 1024 * 1024) {
      return res.status(400).json({ message: "Image exceeds the 8 MB limit" });
    }

    const sha256 = crypto.createHash("sha256").update(req.file.buffer).digest("hex");
    const duplicate = await ImageEvidence.findOne({ workId, sha256 }).lean();
    if (duplicate) {
      return res.status(409).json({
        message: "This image has already been uploaded for the Work ID",
        evidenceId: duplicate._id,
        approvalStatus: duplicate.approvalStatus
      });
    }

    const extension = req.file.mimetype === "image/png"
      ? "png"
      : req.file.mimetype === "image/webp" ? "webp" : "jpg";
    const storedName = `${crypto.randomUUID()}.${extension}`;
    const storedPath = path.join(evidenceDirectory, storedName);
    fs.writeFileSync(storedPath, req.file.buffer, { mode: 0o600 });

    const evidence = await ImageEvidence.create({
      work: work._id,
      workId,
      imageUrl: `/api/evidence/file/${storedName}`,
      storageReference: storedName,
      imageType,
      approvalStatus: "pending",
      uploadedBy: req.currentUser._id,
      uploadedByName: req.currentUser.name,
      uploadedAt: new Date(),
      description: String(req.body.description || "").trim() || null,
      isDemoData: work.isTestData === true,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      sha256,
      approvalHistory: [{
        action: "pending",
        by: req.currentUser._id,
        at: new Date(),
        comments: "Pending Engineering Officer approval"
      }]
    });
    res.status(201).json(evidence);
  } catch (error) {
    next(error);
  }
}

export async function approveEvidence(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.evidenceId)) {
      return res.status(400).json({ message: "Invalid evidence ID" });
    }
    const action = String(req.body.action || "").trim().toLowerCase();
    if (!["approved", "returned"].includes(action)) {
      return res.status(400).json({ message: "action must be approved or returned" });
    }
    const evidence = await ImageEvidence.findById(req.params.evidenceId);
    if (!evidence) return res.status(404).json({ message: "Evidence not found" });

    evidence.approvalStatus = action;
    evidence.approvalHistory.push({
      action,
      by: req.currentUser._id,
      at: new Date(),
      comments: String(req.body.comments || "").trim() || null
    });
    await evidence.save();
    await ReviewRecord.create({
      subjectType: "image_evidence",
      subjectId: evidence._id,
      workId: evidence.workId,
      action,
      comments: String(req.body.comments || "").trim() || null,
      reviewedBy: req.currentUser._id,
      reviewedByName: req.currentUser.name,
      reviewedRole: req.currentUser.role,
      isDemoData: evidence.isDemoData
    });
    await AuditLog.create({
      action: `image_evidence.${action}`,
      entityType: "ImageEvidence",
      entityId: evidence._id,
      workId: evidence.workId,
      actorId: req.currentUser._id,
      actorName: req.currentUser.name,
      actorRole: req.currentUser.role,
      ipAddress: req.ip,
      userAgent: req.get("user-agent") || null,
      isDemoData: evidence.isDemoData,
      details: { comments: req.body.comments || null }
    });
    res.json(evidence);
  } catch (error) {
    next(error);
  }
}

export async function serveEvidence(req, res) {
  const storageReference = path.basename(req.params.storageReference);
  const evidence = await ImageEvidence.findOne({ storageReference }).lean();
  if (!evidence) return res.status(404).json({ message: "Evidence not found" });
  if (evidence.approvalStatus !== "approved") {
    return res.status(403).json({ message: "Evidence is not approved" });
  }
  const filePath = path.join(evidenceDirectory, storageReference);
  if (!fs.existsSync(filePath)) return res.status(404).json({ message: "Evidence file not found" });
  res.type(evidence.mimeType);
  res.set("Cache-Control", "private, no-store");
  res.sendFile(filePath);
}
