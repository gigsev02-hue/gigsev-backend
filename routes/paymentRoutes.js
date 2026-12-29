const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");

const {
  createRegistrationPaymentLink,
  getRegistrationPaymentStatus,
} = require("../controllers/paymentController");

// Rider authentication required
router.use(protect);

router.post(
  "/registration/create-link",
  createRegistrationPaymentLink
);

router.get(
  "/registration/status",
  getRegistrationPaymentStatus
);

module.exports = router;