import { Router } from "express";
import { reversePlace, routeBetween, suggestPlaces } from "../utils/maps.js";
import { discoverNearby } from "../utils/discover.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const num = (value) => (value === undefined || value === "" ? NaN : Number(value));

router.get(
  "/suggest",
  asyncHandler(async (req, res) => {
    const places = await suggestPlaces(req.query.q, { lat: num(req.query.lat), lng: num(req.query.lng) });
    res.json({ places });
  })
);

router.get(
  "/reverse",
  asyncHandler(async (req, res) => {
    const label = await reversePlace(num(req.query.lat), num(req.query.lng));
    res.json({ label });
  })
);

router.get(
  "/route",
  asyncHandler(async (req, res) => {
    const route = await routeBetween(
      { lat: num(req.query.fromLat), lng: num(req.query.fromLng) },
      { lat: num(req.query.toLat), lng: num(req.query.toLng) }
    );
    if (!route) return res.status(400).json({ message: "Valid from and to coordinates are required." });
    res.json({ route });
  })
);

/** Places to visit, hotels and restaurants around a point (a visitor's location or a place they picked). */
router.get(
  "/discover",
  asyncHandler(async (req, res) => {
    const lat = num(req.query.lat);
    const lng = num(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return res.status(400).json({ message: "Valid lat and lng are required." });
    }
    const [result, label] = await Promise.all([discoverNearby({ lat, lng, partnerOnly: req.query.partnerOnly === "1" }), reversePlace(lat, lng)]);
    res.json({ ...result, center: { lat, lng, label: label || "" } });
  })
);

export default router;
