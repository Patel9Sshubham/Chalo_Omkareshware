import { Router } from "express";
import {
  getBookings,
  getChannels,
  getDrivers,
  getMessageLog,
  sendDriverPassword,
  getNotifications,
  getPayments,
  getSupportTickets,
  getTableBookings,
  getUsers,
  summary,
  updateBookingStatus,
  updateDriverStatus,
  updateSupportTicket,
  updateTableBookingStatus
} from "../controllers/dashboardController.js";
import { protectAdmin } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/summary", protectAdmin, asyncHandler(summary));
router.get("/table-bookings", protectAdmin, asyncHandler(getTableBookings));
router.patch("/table-bookings/:id", protectAdmin, asyncHandler(updateTableBookingStatus));
router.get("/messages", protectAdmin, asyncHandler(getMessageLog));
router.get("/channels", protectAdmin, asyncHandler(getChannels));
router.post("/drivers/:id/password", protectAdmin, asyncHandler(sendDriverPassword));
router.get("/users", protectAdmin, asyncHandler(getUsers));
router.get("/drivers", protectAdmin, asyncHandler(getDrivers));
router.get("/bookings", protectAdmin, asyncHandler(getBookings));
router.get("/payments", protectAdmin, asyncHandler(getPayments));
router.get("/notifications", protectAdmin, asyncHandler(getNotifications));
router.get("/tickets", protectAdmin, asyncHandler(getSupportTickets));
router.patch("/bookings/:id", protectAdmin, asyncHandler(updateBookingStatus));
router.patch("/drivers/:id", protectAdmin, asyncHandler(updateDriverStatus));
router.patch("/tickets/:id", protectAdmin, asyncHandler(updateSupportTicket));

export default router;
