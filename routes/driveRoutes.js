
const express = require("express");
const router = express.Router();

const {
  getGoogleAuthUrl,
  googleOAuthCallback,
} = require("../controllers/driveController");

// Generate Google authorization URL
router.get("/auth-url", getGoogleAuthUrl);

// Google OAuth callback
router.get("/oauth2callback", googleOAuthCallback);

module.exports = router;
