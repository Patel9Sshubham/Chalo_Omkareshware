import express from "express";
import dotenv from "dotenv";
import morgan from "morgan";
import authRoutes from "./routes/authRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import listingRoutes from "./routes/listingRoutes.js";
import pricingRoutes from "./routes/pricingRoutes.js";
import blogRoutes from "./routes/blogRoutes.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import settingsRoutes from "./routes/settingsRoutes.js";
import applicationRoutes from "./routes/applicationRoutes.js";
import mediaRoutes from "./routes/mediaRoutes.js";
import { connectDB, resolveMongoUri } from "./config/db.js";
import { migrateLocalMediaToDatabase } from "./utils/mediaMigration.js";
import {
  apiLimiter,
  assertProductionConfig,
  corsMiddleware,
  errorHandler,
  healthHandler,
  loginLimiter,
  notFoundHandler,
  securityHeaders
} from "./middleware/security.js";
import { installProcessHandlers } from "./utils/monitor.js";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();
assertProductionConfig("admin-backend");
installProcessHandlers("admin-backend");

const app = express();
const port = process.env.PORT || 4001;
const uploadsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");
let dbReady = false;
let dbStatusMessage = "Database is connecting...";

app.set("trust proxy", Number(process.env.TRUST_PROXY ?? (process.env.NODE_ENV === "production" ? 1 : 0)));
app.disable("x-powered-by");
app.use(securityHeaders());
app.use(corsMiddleware());
// Admin uploads arrive base64-encoded, so this limit has to stay above MAX_UPLOAD_BYTES.
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || "25mb" }));
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use("/api", apiLimiter);
app.use("/uploads", express.static(uploadsDir));
app.get("/api/health", healthHandler("admin-backend"));
app.post("/api/admin/auth/login", loginLimiter);

app.use((req, res, next) => {
  if (req.path === "/api/health") {
    return next();
  }

  if (!dbReady) {
    return res.status(503).json({
      message: dbStatusMessage
    });
  }

  return next();
});

app.use("/api/admin/auth", authRoutes);
app.use("/api/admin/dashboard", dashboardRoutes);
app.use("/api/admin/listings", listingRoutes);
app.use("/api/admin/pricing", pricingRoutes);
app.use("/api/admin/blogs", blogRoutes);
app.use("/api/admin/reviews", reviewRoutes);
app.use("/api/admin/uploads", uploadRoutes);
app.use("/api/admin/settings", settingsRoutes);
app.use("/api/admin", applicationRoutes);
app.use("/api/media", mediaRoutes);

app.use(notFoundHandler);
app.use(errorHandler("admin-backend"));

async function start() {
  const mongoUri = resolveMongoUri();
  app.listen(port, () => {
    console.log(`Admin backend running on port ${port}`);
  });

  connectDB(mongoUri)
    .then(() => {
      dbReady = true;
      dbStatusMessage = "Database is ready.";
      console.log("Admin backend connected to MongoDB successfully.");
      migrateLocalMediaToDatabase()
        .then((report) => {
          console.log(
            `Media migration complete. Moved ${report.movedLocalFiles} local file(s) and ` +
              `${report.movedInlineImages} inline image(s) into the database, updated ${report.documentsUpdated} document(s).`
          );
          if (report.missingFiles.length) {
            console.warn(
              `${report.missingFiles.length} image file(s) could not be found on this machine and must be re-uploaded ` +
                `from the admin site: ${report.missingFiles.join(", ")}`
            );
          }
        })
        .catch((error) => console.error("Admin backend media migration failed:", error));
    })
    .catch((error) => {
      dbReady = false;
      dbStatusMessage = error?.message || "Database connection failed.";
      console.error("Admin backend MongoDB connection failed:", error);
    });
}

start().catch((error) => {
  console.error("Failed to start admin backend:", error);
  process.exit(1);
});

