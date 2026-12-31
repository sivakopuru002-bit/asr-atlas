import crypto from "crypto";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Work from "../models/Work.js";
import Assignment from "../models/Assignment.js";
import FieldReport from "../models/FieldReport.js";
import ReviewRecord from "../models/ReviewRecord.js";
import AuditLog from "../models/AuditLog.js";

const evidenceDirectory = path.resolve("private/evidence");
fs.mkdirSync(evidenceDirectory, { recursive: true });

export async function login(req, res, next) {
  try {
    const employeeId = String(req.body.employeeId || "").trim().toUpperCase();
    const password = String(req.body.password || "");
    if (!employeeId || !password) {
      return res.status(400).json({ message: "Employee ID and password are required" });
    }

    const user = await User.findOne({ employeeId, active: true }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: "Invalid employee credentials" });
    }

    const token = jwt.sign(
      { userId: user._id.toString(), role: user.role, employeeId: user.employeeId },
      process.env.JWT_SECRET || "development-only-change-this-secret",
      { expiresIn: process.env.JWT_EXPIRES_IN || "8h" }
    );
    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        employeeId: user.employeeId,
        role: user.role,
        assignedMandals: user.assignedMandals
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function me(req, res) {
  const user = await User.findById(req.auth.userId).lean();
  res.json(user);
}

export async function assignedWorkList(req, res, next) {
  try {
    const user = req.currentUser;
    const filter = {};
    if (user.assignedMandals?.length) filter.mandal = { $in: user.assignedMandals };

    if (user.role === "engineering_assistant") {
      const assignments = await Assignment.find({
        officerName: user.name,
        role: "Engineering Assistant",
        active: true
      }).select("workId").lean();
      if (assignments.length) {
        filter.workId = { $in: assignments.map((item) => item.workId) };
      } else if (!user.assignedMandals?.length) {
        filter.workId = /^$/;
      }
    }

    const works = await Work.find(filter)
      .select("workId officialWorkName department assetType mandal gramPanchayat habitation habitationId location isTestData status physicalProgress")
      .sort({ mandal: 1, workId: 1 })
      .lean();
    res.json(works);
  } catch (error) {
    next(error);
  }
}

export async function submitFieldReport(req, res, next) {
  try {
    const user = req.currentUser;
    const body = req.body;
    const workId = String(body.workId || "").trim().toUpperCase();
    if (!workId) return res.status(400).json({ message: "workId is required" });

    const work = await Work.findOne({ workId });
    if (!work) return res.status(404).json({ message: "Official work record not found" });

    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const accuracyMetres = body.accuracyMetres === "" ? null : Number(body.accuracyMetres);
    const physicalProgress = Number(body.physicalProgress);
    const visitDate = new Date(body.visitDate);

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return res.status(400).json({ message: "Valid live GPS coordinates are required" });
    }
    if (!Number.isFinite(physicalProgress) || physicalProgress < 0 || physicalProgress > 100) {
      return res.status(400).json({ message: "Physical progress must be between 0 and 100" });
    }
    if (Number.isNaN(visitDate.getTime())) {
      return res.status(400).json({ message: "A valid visit date is required" });
    }
    if (!String(body.remarks || "").trim()) {
      return res.status(400).json({ message: "Remarks are required" });
    }
    if (!req.files?.length) {
      return res.status(400).json({ message: "At least one live-camera photo is required" });
    }

    const startOfDay = new Date(visitDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(startOfDay);
    endOfDay.setHours(23, 59, 59, 999);
    const duplicate = await FieldReport.findOne({
      workId,
      submittedBy: user._id,
      visitDate: { $gte: startOfDay, $lte: endOfDay }
    });
    if (duplicate) {
      return res.status(409).json({
        message: "A field report already exists for this work on the selected visit date",
        reportReference: duplicate.reportReference
      });
    }

    const capturedAt = new Date();
    const photos = [];
    try {
      for (const [index, file] of req.files.entries()) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
          throw Object.assign(new Error("Only JPEG, PNG or WebP live-camera images are allowed"), { status: 400 });
        }
        if (file.size > 8 * 1024 * 1024) {
          throw Object.assign(new Error("Photo exceeds the 8 MB limit"), { status: 400 });
        }

        const sha256 = crypto.createHash("sha256").update(file.buffer).digest("hex");
        const extension = file.mimetype === "image/png" ? "png" : file.mimetype === "image/webp" ? "webp" : "jpg";
        const storedName = `${crypto.randomUUID()}.${extension}`;
        fs.writeFileSync(path.join(evidenceDirectory, storedName), file.buffer, { mode: 0o600 });

        photos.push({
          originalName: `live-camera-${index + 1}.${extension}`,
          storedName,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          sha256,
          capturedAt
        });
      }
    } catch (error) {
      for (const photo of photos) {
        fs.rmSync(path.join(evidenceDirectory, photo.storedName), { force: true });
      }
      throw error;
    }

    const reportReference = `FR-${capturedAt.getUTCFullYear()}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
    const report = await FieldReport.create({
      reportReference,
      work: work._id,
      workId,
      habitationId: work.habitationId,
      mandal: work.mandal,
      gramPanchayat: work.gramPanchayat,
      habitation: work.habitation,
      submittedBy: user._id,
      submittedByName: user.name,
      submittedAt: capturedAt,
      visitDate,
      location: {
        type: "Point",
        coordinates: [longitude, latitude],
        accuracyMetres: Number.isFinite(accuracyMetres) ? accuracyMetres : null
      },
      physicalProgress,
      workStatus: body.workStatus,
      issues: body.issues || null,
      remarks: String(body.remarks).trim(),
      photos,
      isDemoData: work.isTestData === true
    });
    res.status(201).json(report);
  } catch (error) {
    next(error);
  }
}

export async function getFieldReports(req, res, next) {
  try {
    const filter = {};
    if (req.currentUser.role === "engineering_assistant") {
      filter.submittedBy = req.currentUser._id;
    }
    if (req.query.workId) filter.workId = String(req.query.workId).trim().toUpperCase();
    if (req.query.reviewStatus) filter.reviewStatus = req.query.reviewStatus;

    const reports = await FieldReport.find(filter)
      .sort({ submittedAt: -1 })
      .lean();
    res.json(reports);
  } catch (error) {
    next(error);
  }
}

export async function getFieldReport(req, res, next) {
  try {
    const report = await FieldReport.findById(req.params.reportId).lean();
    if (!report) return res.status(404).json({ message: "Field report not found" });
    if (req.currentUser.role === "engineering_assistant" &&
        String(report.submittedBy) !== String(req.currentUser._id)) {
      return res.status(403).json({ message: "You cannot view another user's report" });
    }
    res.json(report);
  } catch (error) {
    next(error);
  }
}

export async function reviewFieldReport(req, res, next) {
  try {
    const reviewStatus = req.body.reviewStatus;
    if (!["under_review", "approved", "returned", "reinspection"].includes(reviewStatus)) {
      return res.status(400).json({ message: "Invalid review status" });
    }
    const report = await FieldReport.findByIdAndUpdate(
      req.params.reportId,
      {
        $set: {
          reviewStatus,
          reviewedBy: req.currentUser._id,
          reviewComments: String(req.body.reviewComments || "").trim() || null,
          reviewedAt: new Date()
        }
      },
      { new: true, runValidators: true }
    ).lean();
    if (!report) return res.status(404).json({ message: "Field report not found" });
    await ReviewRecord.create({
      subjectType: "field_report",
      subjectId: report._id,
      workId: report.workId,
      action: reviewStatus,
      comments: req.body.reviewComments || null,
      reviewedBy: req.currentUser._id,
      reviewedByName: req.currentUser.name,
      reviewedRole: req.currentUser.role,
      isDemoData: report.isDemoData
    });
    await AuditLog.create({
      action: `field_report.${reviewStatus}`,
      entityType: "FieldReport",
      entityId: report._id,
      workId: report.workId,
      actorId: req.currentUser._id,
      actorName: req.currentUser.name,
      actorRole: req.currentUser.role,
      ipAddress: req.ip,
      userAgent: req.get("user-agent") || null,
      isDemoData: report.isDemoData,
      details: { reviewComments: req.body.reviewComments || null }
    });
    res.json(report);
  } catch (error) {
    next(error);
  }
}

export function getEvidence(req, res) {
  const report = req.reportEvidence;
  const photo = report.photos.find((item) => item._id.toString() === req.params.photoId);
  if (!photo) return res.status(404).json({ message: "Photo not found" });
  const filePath = path.join(evidenceDirectory, photo.storedName);
  if (!fs.existsSync(filePath)) return res.status(404).json({ message: "Evidence file not found" });
  res.type(photo.mimeType);
  res.set("Cache-Control", "private, no-store");
  res.sendFile(filePath);
}
