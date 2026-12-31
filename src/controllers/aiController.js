import crypto from "crypto";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import Work from "../models/Work.js";
import FieldReport from "../models/FieldReport.js";
import ImageEvidence from "../models/ImageEvidence.js";
import ImageComparison from "../models/ImageComparison.js";
import ReviewRecord from "../models/ReviewRecord.js";
import AuditLog from "../models/AuditLog.js";

const evidenceDirectory = path.resolve("private/evidence");
const diffDirectory = path.resolve("private/ai-diffs");
fs.mkdirSync(diffDirectory, { recursive: true });

function photoPath(photo) {
  return path.join(evidenceDirectory, photo.storedName);
}

async function findApprovedReport(reportId) {
  if (!mongoose.isValidObjectId(reportId)) return null;
  return FieldReport.findOne({
    _id: reportId,
    reviewStatus: "approved"
  }).lean();
}

export async function eligibleSitePhotos(req, res, next) {
  try {
    const workId = String(req.params.workId || "").trim().toUpperCase();
    const work = await Work.findOne({ workId }).lean();
    if (!work) return res.status(404).json({ message: "Work not found" });

    const evidence = await ImageEvidence.find({
      workId,
      approvalStatus: "approved"
    }).sort({ uploadedAt: 1 }).lean();

    const photos = evidence.map((item) => ({
      evidenceId: item._id,
      imageType: item.imageType,
      imageUrl: item.imageUrl,
      uploadUrl: item.imageUrl,
      visitDate: item.uploadedAt,
      uploadedAt: item.uploadedAt,
      uploadedByName: item.uploadedByName,
      description: item.description,
      isDemoData: item.isDemoData,
      originalName: item.originalName,
      mimeType: item.mimeType
    }));

    res.json({
      workId,
      workName: work.officialWorkName,
      mandal: work.mandal,
      gramPanchayat: work.gramPanchayat,
      habitation: work.habitation,
      photos
    });
  } catch (error) {
    next(error);
  }
}

export async function submitComparison(req, res, next) {
  try {
    const workId = String(req.body.workId || "").trim().toUpperCase();
    const {
      previousEvidenceId,
      currentEvidenceId,
      previousReportId,
      previousPhotoId,
      currentReportId,
      currentPhotoId
    } = req.body;
    if (!workId) return res.status(400).json({ message: "workId is required" });

    const work = await Work.findOne({ workId }).lean();
    if (!work) return res.status(404).json({ message: "Work not found" });

    let previousEvidence = null;
    let currentEvidence = null;
    let previousPath = null;
    let currentPath = null;
    let previousPhoto = null;
    let currentPhoto = null;
    let previousReport = null;
    let currentReport = null;

    if (previousEvidenceId || currentEvidenceId) {
      if (!previousEvidenceId || !currentEvidenceId) {
        return res.status(400).json({ message: "Both previous and current evidence IDs are required" });
      }
      if (!mongoose.isValidObjectId(previousEvidenceId) || !mongoose.isValidObjectId(currentEvidenceId)) {
        return res.status(400).json({ message: "Invalid evidence ID" });
      }
      [previousEvidence, currentEvidence] = await Promise.all([
        ImageEvidence.findOne({ _id: previousEvidenceId, workId, imageType: "previous", approvalStatus: "approved" }).lean(),
        ImageEvidence.findOne({ _id: currentEvidenceId, workId, imageType: "current", approvalStatus: "approved" }).lean()
      ]);
      if (!previousEvidence || !currentEvidence) {
        return res.status(400).json({ message: "Both selected images must be approved evidence for this Work ID" });
      }
      if (previousEvidenceId === currentEvidenceId) {
        return res.status(400).json({ message: "Previous and current images must be different evidence records" });
      }
      previousPath = path.join(evidenceDirectory, previousEvidence.storageReference);
      currentPath = path.join(evidenceDirectory, currentEvidence.storageReference);
    } else {
      if (!previousReportId || !previousPhotoId || !currentReportId || !currentPhotoId) {
        return res.status(400).json({ message: "Previous and current approved report/photo IDs are required" });
      }
      [previousReport, currentReport] = await Promise.all([
        findApprovedReport(previousReportId),
        findApprovedReport(currentReportId)
      ]);
      if (!previousReport || !currentReport) {
        return res.status(400).json({ message: "Both source reports must be approved field evidence" });
      }
      if (previousReport.workId !== workId || currentReport.workId !== workId) {
        return res.status(400).json({ message: "Selected reports do not belong to this Work ID" });
      }
      previousPhoto = previousReport.photos.find((photo) => photo._id.toString() === previousPhotoId);
      currentPhoto = currentReport.photos.find((photo) => photo._id.toString() === currentPhotoId);
      if (!previousPhoto || !currentPhoto) {
        return res.status(400).json({ message: "Selected photo was not found in its approved report" });
      }
      previousPath = photoPath(previousPhoto);
      currentPath = photoPath(currentPhoto);
    }

    if (!fs.existsSync(previousPath) || !fs.existsSync(currentPath)) {
      return res.status(404).json({ message: "Verified evidence file is missing" });
    }

    const existing = previousEvidence
      ? await ImageComparison.findOne({ workId, previousEvidence: previousEvidence._id, currentEvidence: currentEvidence._id })
      : await ImageComparison.findOne({ workId, previousPhotoId: previousPhoto._id, currentPhotoId: currentPhoto._id });
    if (existing) return res.status(200).json(existing);

    const aiUrl = process.env.AI_SERVICE_URL || "http://localhost:8001";
    const form = new FormData();
    const previousMime = previousEvidence?.mimeType || previousPhoto?.mimeType || "image/jpeg";
    const currentMime = currentEvidence?.mimeType || currentPhoto?.mimeType || "image/jpeg";
    form.append("previous", new Blob([fs.readFileSync(previousPath)], { type: previousMime }), "previous.jpg");
    form.append("current", new Blob([fs.readFileSync(currentPath)], { type: currentMime }), "current.jpg");
    form.append("work_id", workId);

    const response = await fetch(`${aiUrl}/compare`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(Number(process.env.AI_SERVICE_TIMEOUT_MS) || 120000)
    });
    if (!response.ok) {
      const details = await response.text();
      return res.status(502).json({ message: "AI image service failed", details });
    }
    const result = await response.json();
    if (!result?.alignment || !result?.ai_report) {
      return res.status(502).json({ message: "AI image service returned an invalid result" });
    }

    const diffName = `${crypto.randomUUID()}.png`;
    const diffPath = path.join(diffDirectory, diffName);
    if (!result.diff_image_base64) {
      return res.status(502).json({ message: "AI image service did not return a difference image" });
    }
    fs.writeFileSync(diffPath, Buffer.from(result.diff_image_base64, "base64"), { mode: 0o600 });

    const comparison = await ImageComparison.create({
      work: work._id,
      workId,
      previousReport: previousReport?._id || null,
      currentReport: currentReport?._id || null,
      previousEvidence: previousEvidence?._id || null,
      currentEvidence: currentEvidence?._id || null,
      previousPhotoId: previousPhoto?._id || null,
      currentPhotoId: currentPhoto?._id || null,
      previousPhotoPath: previousPath,
      currentPhotoPath: currentPath,
      diffImagePath: diffPath,
      changePercent: result.change_percent,
      changedAreaCount: result.changed_area_count,
      regions: result.regions,
      alignment: result.alignment,
      aiReport: {
        observations: result.ai_report.observations,
        confidence: result.ai_report.confidence,
        limitations: result.ai_report.limitations,
        method: result.ai_report.method
      },
      isDemoData: work.isTestData === true,
      comparisonDate: new Date(),
      createdBy: req.currentUser._id
    });
    res.status(201).json(comparison);
  } catch (error) {
    next(error);
  }
}

export async function listComparisons(req, res, next) {
  try {
    const filter = {};
    if (req.query.workId) filter.workId = String(req.query.workId).trim().toUpperCase();
    if (req.query.reviewStatus) filter.reviewStatus = req.query.reviewStatus;
    const comparisons = await ImageComparison.find(filter)
      .populate("previousEvidence", "storageReference originalName uploadedAt isDemoData")
      .populate("currentEvidence", "storageReference originalName uploadedAt isDemoData")
      .populate("createdBy", "name employeeId")
      .sort({ createdAt: -1 })
      .lean();
    res.json(comparisons);
  } catch (error) {
    next(error);
  }
}

export async function getComparison(req, res, next) {
  try {
    const comparison = await ImageComparison.findById(req.params.comparisonId).lean();
    if (!comparison) return res.status(404).json({ message: "Comparison not found" });
    res.json(comparison);
  } catch (error) {
    next(error);
  }
}

export async function reviewComparison(req, res, next) {
  try {
    const reviewStatus = req.body.reviewStatus;
    const officerDecision = req.body.officerDecision;
    if (!["pending_review", "reviewed", "needs_recheck"].includes(reviewStatus)) {
      return res.status(400).json({ message: "Invalid review status" });
    }
    if (!["not_decided", "verified_change", "uncertain", "no_visible_change"].includes(officerDecision)) {
      return res.status(400).json({ message: "Invalid officer decision" });
    }

    const comparison = await ImageComparison.findByIdAndUpdate(
      req.params.comparisonId,
      {
        $set: {
          reviewStatus,
          officerDecision,
          officerComments: String(req.body.officerComments || "").trim() || null,
          reviewedBy: req.currentUser._id,
          reviewedAt: new Date()
        }
      },
      { new: true, runValidators: true }
    ).lean();
    if (!comparison) return res.status(404).json({ message: "Comparison not found" });
    await ReviewRecord.create({
      subjectType: "image_comparison",
      subjectId: comparison._id,
      workId: comparison.workId,
      action: officerDecision,
      comments: String(req.body.officerComments || "").trim() || null,
      reviewedBy: req.currentUser._id,
      reviewedByName: req.currentUser.name,
      reviewedRole: req.currentUser.role,
      isDemoData: comparison.isDemoData
    });
    await AuditLog.create({
      action: `image_comparison.${reviewStatus}.${officerDecision}`,
      entityType: "ImageComparison",
      entityId: comparison._id,
      workId: comparison.workId,
      actorId: req.currentUser._id,
      actorName: req.currentUser.name,
      actorRole: req.currentUser.role,
      ipAddress: req.ip,
      userAgent: req.get("user-agent") || null,
      isDemoData: comparison.isDemoData,
      details: { officerComments: req.body.officerComments || null }
    });
    res.json(comparison);
  } catch (error) {
    next(error);
  }
}

export function serveDiff(req, res) {
  const filePath = req.comparisonEvidence.diffImagePath;
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ message: "Difference image not found" });
  }
  res.type("image/png");
  res.set("Cache-Control", "private, no-store");
  res.sendFile(filePath);
}
