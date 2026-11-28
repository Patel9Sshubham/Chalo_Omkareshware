import { Router } from "express";

const router = Router();

/**
 * Business details shown in the website footer and policy pages. They come from
 * environment variables so they can be changed in Coolify without rebuilding the site.
 * Anything left empty is simply not shown, so the site never displays made-up contact details.
 */
router.get("/", (_req, res) => {
  const env = process.env;
  res.json({
    businessName: env.BUSINESS_NAME || "Chalo Omkareshwar",
    legalName: env.BUSINESS_LEGAL_NAME || env.BUSINESS_NAME || "Chalo Omkareshwar",
    supportEmail: env.SUPPORT_EMAIL || "",
    supportPhone: env.SUPPORT_PHONE || "",
    address: env.BUSINESS_ADDRESS || "",
    grievanceOfficer: env.GRIEVANCE_OFFICER_NAME || "",
    grievanceEmail: env.GRIEVANCE_OFFICER_EMAIL || env.SUPPORT_EMAIL || "",
    jurisdiction: env.LEGAL_JURISDICTION || "",
    cancellationFeeMin: Number(env.CANCELLATION_FEE_MIN || 20),
    cancellationFeePercent: Number(env.CANCELLATION_FEE_PERCENT || 15)
  });
});

export default router;
