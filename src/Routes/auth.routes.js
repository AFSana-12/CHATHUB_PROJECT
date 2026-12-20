import express from "express";
import { registerUser, generateToken, loginUser, LogOutUser, forgotPassword, resetPassword } from "../Controller/auth.controller.js";
import { protect } from "../Middlewares/auth.Middleware.js";
import passport from "../../Config/passport.js";
import { loginRateLimiter, rateLimit ,accountRateLimit} from "../Middlewares/rateLimit.middleware.js";

const router = express.Router();

// 1. FIRST, define all your rate limiters using the factory function
const forgotPasswordLimiter = rateLimit({
  keyPrefix: 'forgot-password',
  limit: 3,
  windowSeconds: 15 * 60,
  failClosed: true,
});

const forgotPasswordAccountLimiter = accountRateLimit({
  keyPrefix: 'forgot-password',
  limit: 3,
  windowSeconds: 15 * 60,
});

const resetPasswordLimiter = rateLimit({
  keyPrefix: 'reset-password',
  limit: 5,
  windowSeconds: 15 * 60,
  failClosed: true,
});

const resetPasswordAccountLimiter = accountRateLimit({
  keyPrefix: 'reset-password',
  limit: 5,
  windowSeconds: 15 * 60,
});


// 2. THEN, define your routes using the limiters
router.post("/register", registerUser);
router.post("/login", loginRateLimiter, loginUser);

// Notice we use `forgotPasswordLimiter` here, NOT `rateLimit`
router.post("/forgot-password", forgotPasswordLimiter, forgotPasswordAccountLimiter, forgotPassword);
router.post("/reset-password", resetPasswordLimiter, resetPasswordAccountLimiter, resetPassword);

router.get("/logout", LogOutUser);

router.get("/profile", protect, (req, res) => {
    res.status(200).json({
        success: true,
        user: req.user
    })
});

router.get("/google", passport.authenticate("google", {
    scope: ["profile", "email"],
    session: false
}));

router.get("/google/callback",
    passport.authenticate("google", {
        session: false,
        failureRedirect: `${process.env.CLIENT_URL}/login?error=google-auth-failed`
    }),
    (req, res) => {
        const token = generateToken(req.user);
        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 7 * 24 * 60 * 60 * 1000
        });
        res.redirect(process.env.CLIENT_URL);
    }
);

export default router;