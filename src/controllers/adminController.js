import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import Work from "../models/Work.js";
import Bill from "../models/Bill.js";
import FieldReport from "../models/FieldReport.js";
import ImageComparison from "../models/ImageComparison.js";
import ImageEvidence from "../models/ImageEvidence.js";
import User from "../models/User.js";
import ReviewRecord from "../models/ReviewRecord.js";
import AuditLog from "../models/AuditLog.js";

async function writeAudit(req, data) {
  await AuditLog.create({
    ...data,
    actorId: req.currentUser._id,
    actorName: req.currentUser.name,
    actorRole: req.currentUser.role,
    ipAddress: req.ip,
    userAgent: req.get("user-agent") || null
  });
}

export async function dashboardSummary(req, res, next) {
  try {
    const [
      totalWorks,
      ongoingWorks,
      completedWorks,
      delayedWorks,
      fieldReports,
      pendingFieldReviews,
      pendingBills,
      pendingComparisons
    ] = await Promise.all([
      Work.countDocuments({}),
      Work.countDocuments({ status: { $in: ["in_progress", "planned", "on_hold"] } }),
      Work.countDocuments({ status: "completed" }),
      Work.countDocuments({ status: { $in: ["delayed", "stopped"] } }),
      FieldReport.countDocuments({}),
      FieldReport.countDocuments({ reviewStatus: { $in: ["submitted", "under_review", "reinspection"] } }),
      Bill.countDocuments({ paymentStatus: { $ne: "paid" } }),
      ImageComparison.countDocuments({ reviewStatus: "pending_review" })
    ]);

    const [mandalRows, departmentRows, workStatusRows] = await Promise.all([
      Work.aggregate([
        { $group: { _id: "$mandal", count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]),
      Work.aggregate([
        { $group: { _id: "$department", count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]),
      Work.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ])
    ]);

    res.json({
      dataScope: {
        officialRecords: 0,
        demoRecords: totalWorks,
        label: "Demo/test data currently present. Official records have not been imported."
      },
      cards: {
        totalWorks,
        ongoingWorks,
        completedWorks,
        delayedWorks,
        pendingBills,
        fieldReports,
        pendingReviews: pendingFieldReviews + pendingComparisons
      },
      mandalMonitoring: mandalRows.map((row) => ({ name: row._id, count: row.count })),
      departmentMonitoring: departmentRows.map((row) => ({ name: row._id, count: row.count })),
      workStatusMonitoring: workStatusRows.map((row) => ({ name: row._id, count: row.count }))
    });
  } catch (error) {
    next(error);
  }
}

export async function monitoringReport(req, res, next) {
  try {
    const {
      mandal = "",
      department = "",
      status = "",
      from = "",
      to = "",
      search = "",
      page = "1",
      limit = "25"
    } = req.query;
    const filter = {};
    if (mandal) filter.mandal = mandal;
    if (department) filter.department = department;
    if (status) filter.status = status;
    if (from || to) {
      filter.updatedAt = {};
      if (from) {
        const date = new Date(from);
        if (Number.isNaN(date.getTime())) return res.status(400).json({ message: "Invalid from date" });
        filter.updatedAt.$gte = date;
      }
      if (to) {
        const date = new Date(to);
        if (Number.isNaN(date.getTime())) return res.status(400).json({ message: "Invalid to date" });
        filter.updatedAt.$lte = date;
      }
    }
    if (search) {
      const pattern = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { workId: { $regex: pattern, $options: "i" } },
        { officialWorkName: { $regex: pattern, $options: "i" } },
        { habitation: { $regex: pattern, $options: "i" } }
      ];
    }

    const pageNumber = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 25));
    const [works, total] = await Promise.all([
      Work.find(filter)
        .sort({ updatedAt: -1 })
        .skip((pageNumber - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Work.countDocuments(filter)
    ]);
    res.json({
      works,
      pagination: { page: pageNumber, limit: pageSize, total, pages: Math.ceil(total / pageSize) }
    });
  } catch (error) {
    next(error);
  }
}

export async function reviewQueue(req, res, next) {
  try {
    const [fieldReports, evidence, comparisons] = await Promise.all([
      FieldReport.find({ reviewStatus: { $in: ["submitted", "under_review", "reinspection"] } })
        .sort({ submittedAt: -1 }).lean(),
      ImageEvidence.find({ approvalStatus: "pending" })
        .sort({ uploadedAt: -1 }).lean(),
      ImageComparison.find({ reviewStatus: "pending_review" })
        .sort({ comparisonDate: -1 }).lean()
    ]);
    res.json({ fieldReports, evidence, comparisons });
  } catch (error) {
    next(error);
  }
}

export async function reviewFieldReport(req, res, next) {
  try {
    const action = req.body.action;
    if (!["approved", "returned", "reinspection", "under_review"].includes(action)) {
      return res.status(400).json({ message: "Invalid review action" });
    }
    const report = await FieldReport.findById(req.params.reportId);
    if (!report) return res.status(404).json({ message: "Field report not found" });

    const status = action;
    report.reviewStatus = status;
    report.reviewedBy = req.currentUser._id;
    report.reviewComments = String(req.body.comments || "").trim() || null;
    report.reviewedAt = new Date();
    await report.save();

    await ReviewRecord.create({
      subjectType: "field_report",
      subjectId: report._id,
      workId: report.workId,
      action,
      comments: req.body.comments || null,
      reviewedBy: req.currentUser._id,
      reviewedByName: req.currentUser.name,
      reviewedRole: req.currentUser.role,
      isDemoData: report.isDemoData
    });
    await writeAudit(req, {
      action: `field_report.${action}`,
      entityType: "FieldReport",
      entityId: report._id,
      workId: report.workId,
      isDemoData: report.isDemoData,
      details: { comments: req.body.comments || null }
    });
    res.json(report);
  } catch (error) {
    next(error);
  }
}

export async function listUsers(req, res, next) {
  try {
    const users = await User.find({})
      .select("name employeeId role assignedMandals active createdAt")
      .sort({ name: 1 })
      .lean();
    res.json(users);
  } catch (error) {
    next(error);
  }
}

export async function createUser(req, res, next) {
  try {
    const {
      name,
      employeeId,
      password,
      role,
      assignedMandals = [],
      active = true
    } = req.body;
    if (!name || !employeeId || !password || !role) {
      return res.status(400).json({ message: "name, employeeId, password and role are required" });
    }
    const allowedRoles = [
      "district_administrator",
      "engineering_assistant",
      "ae",
      "aee",
      "dee",
      "ee",
      "data_administrator",
      "admin"
    ];
    if (!allowedRoles.includes(role)) return res.status(400).json({ message: "Invalid role" });
    if (String(password).length < 12) {
      return res.status(400).json({ message: "Password must contain at least 12 characters" });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: String(name).trim(),
      employeeId: String(employeeId).trim().toUpperCase(),
      passwordHash,
      role,
      assignedMandals: Array.isArray(assignedMandals) ? assignedMandals : [],
      active: Boolean(active)
    });
    await writeAudit(req, {
      action: "user.created",
      entityType: "User",
      entityId: user._id,
      isDemoData: false,
      details: { employeeId: user.employeeId, role: user.role }
    });
    res.status(201).json({
      id: user._id,
      name: user.name,
      employeeId: user.employeeId,
      role: user.role,
      assignedMandals: user.assignedMandals,
      active: user.active
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Employee ID already exists" });
    next(error);
  }
}

export async function updateUser(req, res, next) {
  try {
    const updates = {};
    if (req.body.name) updates.name = String(req.body.name).trim();
    if (req.body.role) updates.role = req.body.role;
    if (req.body.assignedMandals) updates.assignedMandals = Array.isArray(req.body.assignedMandals) ? req.body.assignedMandals : [];
    if (typeof req.body.active === "boolean") updates.active = req.body.active;
    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }
    const user = await User.findByIdAndUpdate(req.params.userId, { $set: updates }, { new: true, runValidators: true });
    if (!user) return res.status(404).json({ message: "User not found" });
    await writeAudit(req, {
      action: "user.updated",
      entityType: "User",
      entityId: user._id,
      isDemoData: false,
      details: updates
    });
    res.json({
      id: user._id,
      name: user.name,
      employeeId: user.employeeId,
      role: user.role,
      assignedMandals: user.assignedMandals,
      active: user.active
    });
  } catch (error) {
    next(error);
  }
}

export async function auditLogs(req, res, next) {
  try {
    const pageNumber = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const [logs, total] = await Promise.all([
      AuditLog.find({}).sort({ createdAt: -1 }).skip((pageNumber - 1) * pageSize).limit(pageSize).lean(),
      AuditLog.countDocuments({})
    ]);
    res.json({ logs, pagination: { page: pageNumber, limit: pageSize, total, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    next(error);
  }
}
