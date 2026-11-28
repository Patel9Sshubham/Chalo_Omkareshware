import { Router } from "express";
import {
  cancelTableBooking,
  createTableBooking,
  getMyTableBookings,
  quoteTableBooking,
  reportTablePayment
} from "../controllers/tableBookingController.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/mine", protect, asyncHandler(getMyTableBookings));
router.get("/:slug/quote", asyncHandler(quoteTableBooking));
router.post("/:slug", protect, asyncHandler(createTableBooking));
router.patch("/:bookingId/payment-reference", protect, asyncHandler(reportTablePayment));
router.patch("/:bookingId/cancel", protect, asyncHandler(cancelTableBooking));

export default router;
