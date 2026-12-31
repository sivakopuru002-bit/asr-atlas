import { Router } from "express";
import multer from "multer";
import FieldReport from "../models/FieldReport.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import {
  login,
  me,
  assignedWorkList,
  submitFieldReport,
  getFieldReports,
  getFieldReport,
  reviewFieldReport,
  getEvidence
} from "../controllers/fieldController.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 6, fileSize: 8 * 1024 * 1024 }
});

router.post("/field/auth/login", login);
router.get("/field/me", requireAuth, me);
router.get("/field/works", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), assignedWorkList);
router.post("/field/reports", requireAuth, requireRoles("engineering_assistant"), upload.array("photos", 6), submitFieldReport);
router.get("/field/reports", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), getFieldReports);
router.get("/field/reports/:reportId", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), getFieldReport);
router.put("/field/reports/:reportId/review", requireAuth, requireRoles("ae", "aee", "dee", "ee", "district_administrator", "admin"), reviewFieldReport);
router.get("/field/reports/:reportId/photos/:photoId", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), async (req, res, next) => {
  try {
    const report = await FieldReport.findById(req.params.reportId).lean();
    if (!report) return res.status(404).json({ message: "Field report not found" });
    if (req.auth.role === "engineering_assistant" && String(report.submittedBy) !== String(req.auth.userId)) {
      return res.status(403).json({ message: "You cannot view another user's evidence" });
    }
    req.reportEvidence = report;
    getEvidence(req, res);
  } catch (error) {
    next(error);
  }
});

export default router;
