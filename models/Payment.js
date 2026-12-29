
const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    // ==========================================
    // 1. RIDER DETAILS
    // ==========================================

    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rider",
      required: true,
      index: true,
    },

    // ==========================================
    // 2. PAYMENT PURPOSE
    // ==========================================

    purpose: {
      type: String,
      enum: ["registration", "daily", "wallet"],
      required: true,
      default: "registration",
      index: true,
    },

    // ==========================================
    // 3. PAYMENT AMOUNT
    // Amount stored in paise.
    // ₹2,500 = 250000
    // ₹220 = 22000
    // ==========================================

    amount: {
      type: Number,
      required: true,
      min: 1,
    },

    currency: {
      type: String,
      enum: ["INR"],
      default: "INR",
      required: true,
    },

    // ==========================================
    // 4. UNIQUE PAYMENT REFERENCE
    // ==========================================

    referenceId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    paymentLinkId: {
      type: String,
      default: "",
      trim: true,
      index: true,
    },

    paymentUrl: {
      type: String,
      default: "",
      trim: true,
    },

    razorpayPaymentId: {
      type: String,
      default: "",
      trim: true,
      index: true,
    },

    // ==========================================
    // 5. PAYMENT STATUS
    // ==========================================

    status: {
      type: String,
      enum: [
        "created",
        "pending",
        "paid",
        "failed",
        "cancelled",
        "expired",
      ],
      default: "created",
      index: true,
    },

    paymentMethod: {
      type: String,
      enum: ["upi", "qr", "card", "netbanking", "other", ""],
      default: "",
    },

    paidAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // 6. DAILY PAYMENT VALIDITY
    // Used only for ₹220 daily payments.
    // ==========================================

    validFrom: {
      type: Date,
      default: null,
    },

    expiresAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // 7. WEBHOOK TRACKING
    // ==========================================

    webhookEventIds: {
      type: [String],
      default: [],
    },

    // ==========================================
    // 8. ADDITIONAL INFORMATION
    // ==========================================

    description: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// 9. INDEXES
// ==========================================

// Find latest payment for a rider and purpose.
paymentSchema.index({
  riderId: 1,
  purpose: 1,
  createdAt: -1,
});

// Find active/expired daily payment records.
paymentSchema.index({
  riderId: 1,
  purpose: 1,
  status: 1,
  expiresAt: 1,
});

const Payment = mongoose.model("Payment", paymentSchema);

module.exports = Payment;
