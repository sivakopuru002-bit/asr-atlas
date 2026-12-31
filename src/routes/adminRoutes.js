import { Router } from "express";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import {
  dashboardSummary,
  monitoringReport,
  reviewQueue,
  reviewFieldReport,
  listUsers,
  createUser,
  updateUser,
  auditLogs
} from "../controllers/adminController.js";

const router = Router();

router.get("/admin/dashboard", requireAuth, requireRoles("district_administrator", "aee", "dee", "ee", "admin", "data_administrator"), dashboardSummary);
router.get("/admin/monitoring", requireAuth, requireRoles("district_administrator", "ae", "aee", "dee", "ee", "admin", "data_administrator"), monitoringReport);
router.get("/admin/review-queue", requireAuth, requireRoles("district_administrator", "ae", "aee", "dee", "ee", "admin"), reviewQueue);
router.put("/admin/field-reports/:reportId/review", requireAuth, requireRoles("district_administrator", "ae", "aee", "dee", "ee", "admin"), reviewFieldReport);
router.get("/admin/users", requireAuth, requireRoles("district_administrator", "admin"), listUsers);
router.post("/admin/users", requireAuth, requireRoles("district_administrator", "admin"), createUser);
router.put("/admin/users/:userId", requireAuth, requireRoles("district_administrator", "admin"), updateUser);
router.get("/admin/audit-logs", requireAuth, requireRoles("district_administrator", "admin"), auditLogs);

export default router;
