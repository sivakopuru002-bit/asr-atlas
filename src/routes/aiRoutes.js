import { Router } from "express";
import ImageComparison from "../models/ImageComparison.js";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import {
  eligibleSitePhotos,
  submitComparison,
  listComparisons,
  getComparison,
  reviewComparison,
  serveDiff
} from "../controllers/aiController.js";

const router = Router();

router.get("/ai/works/:workId/photos", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), eligibleSitePhotos);
router.post("/ai/comparisons", requireAuth, requireRoles("ae", "aee", "dee", "ee", "district_administrator", "admin"), submitComparison);
router.get("/ai/comparisons", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), listComparisons);
router.get("/ai/comparisons/:comparisonId", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), getComparison);
router.put("/ai/comparisons/:comparisonId/review", requireAuth, requireRoles("ae", "aee", "dee", "ee", "district_administrator", "admin"), reviewComparison);
router.get("/ai/comparisons/:comparisonId/diff", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), async (req, res, next) => {
  try {
    const comparison = await ImageComparison.findById(req.params.comparisonId).lean();
    if (!comparison) return res.status(404).json({ message: "Comparison not found" });
    req.comparisonEvidence = comparison;
    serveDiff(req, res);
  } catch (error) {
    next(error);
  }
});

export default router;
