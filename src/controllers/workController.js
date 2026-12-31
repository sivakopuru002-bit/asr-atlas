import mongoose from "mongoose";
import Work from "../models/Work.js";
import Bill from "../models/Bill.js";
import Assignment from "../models/Assignment.js";

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function listWorks(req, res, next) {
  try {
    const {
      search = "", mandal = "", status = "", department = "",
      delayed = "", page = "1", limit = "25"
    } = req.query;

    const filter = {};
    if (mandal) filter.mandal = mandal;
    if (status) filter.status = status;
    if (department) filter.department = department;
    if (delayed === "true") filter.status = { $in: ["delayed", "stopped", "on_hold"] };
    if (search) {
      const pattern = escapeRegex(search);
      filter.$or = [
        { workId: { $regex: pattern, $options: "i" } },
        { officialWorkName: { $regex: pattern, $options: "i" } },
        { habitation: { $regex: pattern, $options: "i" } },
        { "contractor.name": { $regex: pattern, $options: "i" } }
      ];
    }

    const pageNumber = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 25));
    const [works, total] = await Promise.all([
      Work.find(filter)
        .select("workId isTestData officialWorkName department assetType mandal gramPanchayat habitation status physicalProgress targetDate approvedCost location")
        .sort({ updatedAt: -1 })
        .skip((pageNumber - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Work.countDocuments(filter)
    ]);

    res.json({
      works,
      pagination: {
        page: pageNumber,
        limit: pageSize,
        total,
        pages: Math.ceil(total / pageSize)
      }
    });
  } catch (error) {
    next(error);
  }
}

export async function getWork(req, res, next) {
  try {
    const work = await Work.findOne({ workId: req.params.workId.toUpperCase() })
      .populate("habitationId", "habitation gramPanchayat mandal location householdCount connectivityStatus")
      .lean();
    if (!work) return res.status(404).json({ message: "Work not found" });

    const [bills, assignments] = await Promise.all([
      Bill.find({ work: work._id }).sort({ billDate: -1 }).lean(),
      Assignment.find({ work: work._id }).sort({ role: 1, assignedFrom: -1 }).lean()
    ]);

    const payment = bills.reduce((totals, bill) => ({
      claimedAmount: totals.claimedAmount + (bill.claimedAmount || 0),
      certifiedAmount: totals.certifiedAmount + (bill.certifiedAmount || 0),
      netAmountPassed: totals.netAmountPassed + (bill.netAmountPassed || 0),
      paidAmount: totals.paidAmount + (bill.paidAmount || 0)
    }), { claimedAmount: 0, certifiedAmount: 0, netAmountPassed: 0, paidAmount: 0 });
    payment.pendingAmount = Math.max(0, payment.netAmountPassed - payment.paidAmount);

    res.json({ work, bills, assignments, payment });
  } catch (error) {
    next(error);
  }
}

export async function createWork(req, res, next) {
  try {
    const requiredFields = ["workId", "officialWorkName", "department", "assetType", "mandal", "gramPanchayat", "habitation", "habitationId"];
    const missing = requiredFields.filter((field) => req.body[field] === undefined || req.body[field] === null || req.body[field] === "");
    if (missing.length) return res.status(400).json({ message: `Missing required fields: ${missing.join(", ")}` });
    if (!mongoose.isValidObjectId(req.body.habitationId)) {
      return res.status(400).json({ message: "habitationId must be a valid MongoDB ObjectId" });
    }

    const work = await Work.create(req.body);
    res.status(201).json(work);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "A work with this Work ID already exists" });
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    next(error);
  }
}

export async function updateWork(req, res, next) {
  try {
    const work = await Work.findOneAndUpdate(
      { workId: req.params.workId.toUpperCase() },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!work) return res.status(404).json({ message: "Work not found" });
    res.json(work);
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    next(error);
  }
}

export async function createBill(req, res, next) {
  try {
    const work = await Work.findOne({ workId: req.params.workId.toUpperCase() });
    if (!work) return res.status(404).json({ message: "Work not found" });
    if (req.body.netAmountPassed > req.body.approvedCost) {
      // This check is informational only; bills can be from earlier cost revisions.
    }
    const bill = await Bill.create({
      ...req.body,
      work: work._id,
      workId: work.workId
    });
    res.status(201).json(bill);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "A bill with this number already exists for this work" });
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    next(error);
  }
}

export async function createAssignment(req, res, next) {
  try {
    const work = await Work.findOne({ workId: req.params.workId.toUpperCase() });
    if (!work) return res.status(404).json({ message: "Work not found" });
    const assignment = await Assignment.create({
      ...req.body,
      work: work._id,
      workId: work.workId
    });
    res.status(201).json(assignment);
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    next(error);
  }
}

export async function workOptions(req, res, next) {
  try {
    const [mandals, departments, statuses] = await Promise.all([
      Work.distinct("mandal"),
      Work.distinct("department"),
      Work.distinct("status")
    ]);
    res.json({
      mandals: mandals.sort(),
      departments: departments.sort(),
      statuses: statuses.sort()
    });
  } catch (error) {
    next(error);
  }
}
