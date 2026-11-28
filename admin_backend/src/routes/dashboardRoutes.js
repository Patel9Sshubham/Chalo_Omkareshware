import { Router } from "express";
import {
  getBookings,
  getChannels,
  getDrivers,
  getMessageLog,
  sendDriverPassword,
  setDriverPassword,
  sendTestEmail,
  getNotifications,
  getPayments,
  getSupportTickets,
  getTableBookings,
  getUsers,
  summary,
  updateBookingPayment,
  updateBookingStatus,
  updateDriverStatus,
  updateTableBookingPayment,
  updateSupportTicket,
  updateTableBookingStatus
} from "../controllers/dashboardController.js";
import { protectAdmin } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

router.get("/summary", protectAdmin, asyncHandler(summary));
router.get("/table-bookings", protectAdmin, asyncHandler(getTableBookings));
router.patch("/table-bookings/:id/payment", protectAdmin, asyncHandler(updateTableBookingPayment));
router.patch("/bookings/:id/payment", protectAdmin, asyncHandler(updateBookingPayment));
router.patch("/table-bookings/:id", protectAdmin, asyncHandler(updateTableBookingStatus));
router.get("/messages", protectAdmin, asyncHandler(getMessageLog));
router.post("/channels/test-email", protectAdmin, asyncHandler(sendTestEmail));
router.get("/channels", protectAdmin, asyncHandler(getChannels));
router.post("/drivers/:id/password", protectAdmin, asyncHandler(sendDriverPassword));
router.put("/drivers/:id/password", protectAdmin, asyncHandler(setDriverPassword));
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
