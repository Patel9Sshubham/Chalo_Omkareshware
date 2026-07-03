import { Router } from "express";
import { protectAdmin } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { updateAdminPassword, updateAdminProfile } from "../controllers/settingsController.js";

const router = Router();

router.put("/profile", protectAdmin, asyncHandler(updateAdminProfile));
router.put("/password", protectAdmin, asyncHandler(updateAdminPassword));

export default router;
