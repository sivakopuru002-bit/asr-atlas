import { Router } from "express";
import {
  getStats,
  getMandals,
  getGramPanchayats,
  getHabitations,
  getHabitation,
  getUnmapped
} from "../controllers/habitationController.js";

const router = Router();

router.get("/stats", getStats);
router.get("/mandals", getMandals);
router.get("/gram-panchayats", getGramPanchayats);
router.get("/unmapped", getUnmapped);
router.get("/habitations", getHabitations);
router.get("/habitations/:id", getHabitation);

export default router;
