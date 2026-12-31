import { Router } from "express";
import { requireRole } from "../middleware/roles.js";
import {
  listWorks,
  getWork,
  createWork,
  updateWork,
  createBill,
  createAssignment,
  workOptions
} from "../controllers/workController.js";

const router = Router();

router.get("/works/options", workOptions);
router.get("/works", listWorks);
router.get("/works/:workId", getWork);
router.post("/works", requireRole("engineer", "admin"), createWork);
router.put("/works/:workId", requireRole("engineer", "admin"), updateWork);
router.post("/works/:workId/bills", requireRole("engineer", "admin"), createBill);
router.post("/works/:workId/assignments", requireRole("engineer", "admin"), createAssignment);

export default router;
