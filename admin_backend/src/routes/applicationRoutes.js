import { Router } from "express";
import { approveApplication, getPrivateMedia, listApplications, rejectApplication } from "../controllers/applicationController.js";
import { protectAdmin } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/applications", protectAdmin, asyncHandler(listApplications));
router.patch("/applications/:id/approve", protectAdmin, asyncHandler(approveApplication));
router.patch("/applications/:id/reject", protectAdmin, asyncHandler(rejectApplication));
router.get("/private-media/:id", protectAdmin, asyncHandler(getPrivateMedia));

export default router;
