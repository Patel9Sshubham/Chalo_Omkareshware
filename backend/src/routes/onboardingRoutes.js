import { Router } from "express";
import { submitBusinessApplication, uploadDriverDocument } from "../controllers/onboardingController.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.post("/uploads/driver-document", asyncHandler(uploadDriverDocument));
router.post("/business-applications", asyncHandler(submitBusinessApplication));

export default router;
