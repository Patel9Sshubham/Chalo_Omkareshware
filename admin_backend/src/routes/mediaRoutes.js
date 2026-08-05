import { Router } from "express";
import { serveMedia } from "../controllers/mediaController.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/:id", asyncHandler(serveMedia));

export default router;
