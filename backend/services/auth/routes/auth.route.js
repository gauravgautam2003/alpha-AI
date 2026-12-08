import express from "express";
import { deductCredits, login, logout, requestOtp, updateUserPayment, verifyOtp } from "../controllers/auth.controller.js";

const router = express.Router();

const requireBillingService = (req, res, next) => {
    const expectedToken = process.env.BILLING_INTERNAL_TOKEN;
    const receivedToken = req.get("x-billing-internal-token");

    if (!expectedToken) {
        return res.status(503).json({ message: "Billing service authentication is not configured" });
    }
    if (!receivedToken || receivedToken !== expectedToken) {
        return res.status(403).json({ message: "Forbidden" });
    }

    next();
};

router.post("/request-otp", requestOtp);
router.post("/verify-otp", verifyOtp);

/**
 * @name login router
 * @description login user using auth controller with /auth/login
 * @type public
 */

router.post("/login", login);

/**
 * @name logout router
 * @description logout user using auth controller with /auth/logout
 * @type public
 */

router.post("/logout", logout);

/**
 * @name updateUserPayment
 * @description update user plan using auth controller with /auth/update-plan
 * @type public
 */

router.post("/update-plan", requireBillingService, updateUserPayment);

/**
 * @name deductCredits
 * @description deduct credits when user use agent using /auth/deduct-credits
 * @type public
 */

router.post("/deduct-credits", deductCredits);

export default router
