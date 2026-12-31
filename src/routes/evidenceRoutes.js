import { Router } from "express";
import { requireAuth, requireRoles } from "../middleware/auth.js";
import {
  evidenceUpload,
  getEvidence,
  uploadEvidence,
  approveEvidence,
  serveEvidence
} from "../controllers/evidenceController.js";

const router = Router();

router.get("/evidence/:workId", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), getEvidence);
router.post("/evidence/upload", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), evidenceUpload.single("image"), uploadEvidence);
router.put("/evidence/:evidenceId/approve", requireAuth, requireRoles("ae", "aee", "dee", "ee", "district_administrator", "admin"), approveEvidence);
router.get("/evidence/file/:storageReference", requireAuth, requireRoles("engineering_assistant", "ae", "aee", "dee", "ee", "district_administrator", "data_administrator", "admin"), serveEvidence);

export default router;
