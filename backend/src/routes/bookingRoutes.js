import { Router } from "express";
import {
  createBooking,
  getMyBookings,
  cancelBooking,
  getBookingDetails,
  getBookingFeed,
  estimateBooking,
  updateBookingLocation,
  setLocationSharing,
  setBookingPaymentMethod,
  reportBookingPayment,
  getNearbyDrivers,
  rateBooking
} from "../controllers/bookingController.js";
import { protect } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/nearby-drivers", protect, asyncHandler(getNearbyDrivers));
router.post("/:bookingId/rating", protect, asyncHandler(rateBooking));
router.get("/mine", protect, asyncHandler(getMyBookings));
router.get("/feed", protect, asyncHandler(getBookingFeed));
router.post("/estimate", asyncHandler(estimateBooking));
router.patch("/:bookingId/location", protect, asyncHandler(updateBookingLocation));
router.patch("/:bookingId/sharing", protect, asyncHandler(setLocationSharing));
router.patch("/:bookingId/payment-method", protect, asyncHandler(setBookingPaymentMethod));
router.patch("/:bookingId/payment-reference", protect, asyncHandler(reportBookingPayment));
router.get("/:bookingId", protect, asyncHandler(getBookingDetails));
router.post("/", protect, asyncHandler(createBooking));
router.patch("/:id/cancel", protect, asyncHandler(cancelBooking));

export default router;
