import { Router } from "express";
import {
  changeDriverPassword,
  getBookingLiveLocation,
  getDriverBookings,
  getDriverDashboard,
  collectRidePayment,
  forgotDriverPassword,
  loginDriver,
  resetDriverPassword,
  updateDriverProfile,
  respondToBooking,
  setPresence,
  updatePresenceLocation,
  updateDriverLocation,
  updateRideStatus
} from "../controllers/driverController.js";
import { otpLimiter } from "../middleware/security.js";
import { protectDriver } from "../middleware/driverAuth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.post("/login", asyncHandler(loginDriver));
router.post("/forgot-password", otpLimiter(8), asyncHandler(forgotDriverPassword));
router.post("/reset-password", otpLimiter(20), asyncHandler(resetDriverPassword));
router.patch("/profile", protectDriver, asyncHandler(updateDriverProfile));
router.put("/password", protectDriver, asyncHandler(changeDriverPassword));
router.patch("/presence", protectDriver, asyncHandler(setPresence));
router.patch("/presence/location", protectDriver, asyncHandler(updatePresenceLocation));
router.get("/dashboard", protectDriver, asyncHandler(getDriverDashboard));
router.get("/bookings", protectDriver, asyncHandler(getDriverBookings));
router.get("/bookings/:id/location", protectDriver, asyncHandler(getBookingLiveLocation));
router.patch("/bookings/:id/status", protectDriver, asyncHandler(updateRideStatus));
router.patch("/bookings/:id/collect-payment", protectDriver, asyncHandler(collectRidePayment));
router.patch("/bookings/:id/driver-location", protectDriver, asyncHandler(updateDriverLocation));
router.patch("/bookings/:id/respond", protectDriver, asyncHandler(respondToBooking));

export default router;
