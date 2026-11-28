import { Router } from "express";
import { protectAdmin } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  getPaymentSettings,
  updateAdminPassword,
  updateAdminProfile,
  updatePaymentSettings
} from "../controllers/settingsController.js";

const router = Router();

router.put("/profile", protectAdmin, asyncHandler(updateAdminProfile));
router.put("/password", protectAdmin, asyncHandler(updateAdminPassword));
router.get("/payment", protectAdmin, asyncHandler(getPaymentSettings));
router.put("/payment", protectAdmin, asyncHandler(updatePaymentSettings));

export default router;
