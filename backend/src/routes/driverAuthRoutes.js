import { Router } from "express";
import {
  changeDriverPassword,
  getBookingLiveLocation,
  getDriverBookings,
  getDriverDashboard,
  collectRidePayment,
  loginDriver,
  respondToBooking,
  setPresence,
  updatePresenceLocation,
  updateDriverLocation,
  updateRideStatus
} from "../controllers/driverController.js";
import { protectDriver } from "../middleware/driverAuth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.post("/login", asyncHandler(loginDriver));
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
