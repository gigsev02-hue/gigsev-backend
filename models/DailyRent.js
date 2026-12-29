const mongoose = require("mongoose");

const dailyRentSchema = new mongoose.Schema(
  {
    riderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Rider",
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      default: 220,
      min: 1,
    },

    cycleStartAt: {
      type: Date,
      required: true,
    },

    dueAt: {
      type: Date,
      required: true,
      index: true,
    },

    deductedAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["scheduled", "paid", "due", "insufficient_balance", "cancelled"],
      default: "scheduled",
      index: true,
    },

    walletTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "WalletTransaction",
      default: null,
    },

    remarks: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

dailyRentSchema.index({ riderId: 1, dueAt: 1 });

module.exports = mongoose.model("DailyRent", dailyRentSchema);