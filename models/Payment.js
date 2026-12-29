
const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rider",
      required: true,
      index: true,
    },

    purpose: {
      type: String,
      enum: ["registration", "wallet"],
      required: true,
      default: "registration",
    },

    // Amount in paise: ₹2,500 = 250000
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

    paidAt: {
      type: Date,
      default: null,
    },

    webhookEventIds: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Useful for finding a rider's latest payment by purpose.
paymentSchema.index({
  riderId: 1,
  purpose: 1,
  createdAt: -1,
});

const Payment = mongoose.model("Payment", paymentSchema);

module.exports = Payment;
