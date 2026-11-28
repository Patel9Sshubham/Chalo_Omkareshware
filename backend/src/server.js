import express from "express";
import dotenv from "dotenv";
import morgan from "morgan";
import authRoutes from "./routes/authRoutes.js";
import listingRoutes from "./routes/listingRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import driverRoutes from "./routes/driverRoutes.js";
import driverAuthRoutes from "./routes/driverAuthRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import blogRoutes from "./routes/blogRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import seoRoutes from "./routes/seoRoutes.js";
import mediaRoutes from "./routes/mediaRoutes.js";
import tableBookingRoutes from "./routes/tableBookingRoutes.js";
import siteRoutes from "./routes/siteRoutes.js";
import onboardingRoutes from "./routes/onboardingRoutes.js";
import placeRoutes from "./routes/placeRoutes.js";
import path from "path";
import { fileURLToPath } from "url";
import { connectDB, resolveMongoUri } from "./config/db.js";
import { seedInitialData } from "./utils/seed.js";
import {
  apiLimiter,
  assertProductionConfig,
  corsMiddleware,
  errorHandler,
  formLimiter,
  uploadLimiter,
  healthHandler,
  loginLimiter,
  placesLimiter,
  notFoundHandler,
  securityHeaders,
  signupLimiter
} from "./middleware/security.js";
import { installProcessHandlers } from "./utils/monitor.js";
import { startDispatchWorker } from "./utils/dispatch.js";

dotenv.config();
assertProductionConfig("backend");
installProcessHandlers("backend");

const app = express();
const port = process.env.PORT || 4000;
const uploadsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");

// Behind Coolify / nginx the real client IP comes from the proxy header, which rate limits depend on.
app.set("trust proxy", Number(process.env.TRUST_PROXY ?? (process.env.NODE_ENV === "production" ? 1 : 0)));
app.disable("x-powered-by");
app.use(securityHeaders());
app.use(corsMiddleware());
// Document uploads arrive base64-encoded, so that one route gets a larger body limit than the rest of the API.
app.use("/api/uploads", express.json({ limit: "6mb" }));
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || "1mb" }));
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use("/api", apiLimiter);
app.use("/uploads", express.static(uploadsDir));
app.get("/api/health", healthHandler("backend"));
app.post("/api/auth/login", loginLimiter);
app.post("/api/auth/register", signupLimiter);
app.post("/api/auth/driver-apply", signupLimiter);
app.post("/api/drivers/auth/login", loginLimiter);
app.post("/api/contact", formLimiter());
app.post("/api/uploads/driver-document", uploadLimiter());
app.post("/api/business-applications", formLimiter());
app.use("/api/auth", authRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/drivers", driverRoutes);
app.use("/api/drivers/auth", driverAuthRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/blogs", blogRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/seo", seoRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/table-bookings", tableBookingRoutes);
app.use("/api/site", siteRoutes);
app.use("/api", onboardingRoutes);
app.use("/api/places", placesLimiter, placeRoutes);

app.use(notFoundHandler);
app.use(errorHandler("backend"));

async function start() {
  const mongoUri = resolveMongoUri();
  await connectDB(mongoUri);
  await seedInitialData();
  startDispatchWorker();
  app.listen(port, () => {
    console.log(`Backend running on port ${port}`);
  });
}

start().catch((error) => {
  console.error("Failed to start backend:", error);
  process.exit(1);
});

