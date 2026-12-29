
const express = require("express");
const router = express.Router();

const {
  registerRider,
  loginRider,
  getMyProfile,
} = require("../controllers/authController");

const protect = require("../middleware/authMiddleware");

// Public routes
router.post("/register", registerRider);
router.post("/login", loginRider);

// Protected routes
router.get("/me", protect, getMyProfile);

module.exports = router;
