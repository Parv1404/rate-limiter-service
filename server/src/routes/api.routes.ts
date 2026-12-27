import express, { type Request, type Response } from "express";
import { getTiers, upsertTier, deleteTier, regenerateApiKey } from "../controllers/admin.controller.js";
import checkLimit from "../controllers/limiter.controller.js";
import signUpHandler from "../controllers/signUp.controller.js";
import signInHandler from "../controllers/signIn.controller.js";
import verifyOTP, { resendOTP } from "../controllers/verifyOTP.controller.js";
import { getMetrics } from "../metrics.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { apiKeyMiddleware } from "../middlewares/apiKeyMiddleware.js";

export const router = express.Router();

// Health check
router.get("/health", (req: Request, res: Response) => {
  res.status(200).send("Service is up and running");
});

// Auth
router.post("/signup", signUpHandler);
router.post("/verify-otp", verifyOTP);
router.post("/resend-otp", resendOTP);
router.post("/signin", signInHandler);

// Tier management — JWT protected, org always from token
router.get("/admin/tiers", authMiddleware, getTiers);
router.post("/admin/tiers", authMiddleware, upsertTier);
router.delete("/admin/tiers/:user_tier", authMiddleware, deleteTier);

// API key management — JWT protected
router.post("/admin/api-key", authMiddleware, regenerateApiKey);

// Limiter — API key protected (org from key, never from body)
router.post("/limiter", apiKeyMiddleware, checkLimit);

// Metrics — JWT protected, org always from token
router.get("/metrics", authMiddleware, (req: Request, res: Response) => {
  const org_name = req.user?.org_name;
  if (!org_name) {
    return res.status(401).json({ message: "Unauthorized: missing org context" });
  }
  res.json(getMetrics(org_name));
});
