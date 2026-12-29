
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const riderSchema = new mongoose.Schema(
  {
    // ==========================================
    // 1. RIDER BASIC DETAILS
    // ==========================================

    fullName: {
      type: String,
      required: [true, "Rider name is required"],
      trim: true,
    },

    mobile: {
      type: String,
      required: [true, "Mobile number is required"],
      unique: true,
      trim: true,
    },

    email: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
    },

    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    // ==========================================
    // 2. OTP AND PASSWORD
    // ==========================================

    mobileVerified: {
      type: Boolean,
      default: false,
    },

    otpVerifiedAt: {
      type: Date,
      default: null,
    },

    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },

    passwordCreatedAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // 3. HUB DETAILS
    // ==========================================

    hubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Hub",
      default: null,
    },

    hubName: {
      type: String,
      default: "",
      trim: true,
    },

    // ==========================================
    // 4. ONBOARDING STATUS
    // ==========================================

    onboardingStep: {
      type: String,
      enum: [
        "registration",
        "security_deposit",
        "kyc_upload",
        "kyc_review",
        "scooter_images",
        "scooter_review",
        "dashboard",
        "completed",
        "cancelled",
      ],
      default: "registration",
    },

    registrationStatus: {
      type: String,
      enum: ["pending", "completed", "rejected"],
      default: "pending",
    },

    // ==========================================
    // 5. ₹2,500 SECURITY DEPOSIT
    // Separate from daily payment and wallet
    // ==========================================

    registrationPayment: {
      amount: {
        type: Number,
        default: 2500,
      },

      status: {
        type: String,
        enum: ["pending", "paid", "failed", "refunded"],
        default: "pending",
      },

      transactionId: {
        type: String,
        default: "",
        trim: true,
      },

      paymentLinkId: {
        type: String,
        default: "",
        trim: true,
      },

      referenceId: {
        type: String,
        default: "",
        trim: true,
      },

      paymentMethod: {
        type: String,
        enum: ["upi", "qr", "other", ""],
        default: "",
      },

      paidAt: {
        type: Date,
        default: null,
      },

      refundedAt: {
        type: Date,
        default: null,
      },
    },

    // ==========================================
    // 6. KYC DOCUMENTS
    // ==========================================

    kyc: {
      aadhaarDocument: {
        type: String,
        default: "",
      },

      panDocument: {
        type: String,
        default: "",
      },

      addressProof: {
        type: String,
        default: "",
      },

      status: {
        type: String,
        enum: [
          "not_submitted",
          "pending",
          "under_review",
          "verified",
          "rejected",
          "reupload_required",
        ],
        default: "not_submitted",
      },

      remarks: {
        type: String,
        default: "",
        trim: true,
      },

      reviewedBy: {
        type: String,
        default: "",
      },

      reviewedAt: {
        type: Date,
        default: null,
      },

      submittedAt: {
        type: Date,
        default: null,
      },
    },

    // ==========================================
    // 7. SCOOTER IMAGES
    // Exactly 5 images required by upload API
    // ==========================================

    scooterImages: {
      type: [String],
      default: [],
      validate: {
        validator: function (images) {
          return images.length === 0 || images.length === 5;
        },
        message: "Exactly 5 scooter images are required.",
      },
    },

    scooterImagesStatus: {
      type: String,
      enum: [
        "not_submitted",
        "pending",
        "under_review",
        "approved",
        "reupload_required",
        "rejected",
      ],
      default: "not_submitted",
    },

    scooterImagesRemarks: {
      type: String,
      default: "",
      trim: true,
    },

    scooterImagesReviewedBy: {
      type: String,
      default: "",
    },

    scooterImagesReviewedAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // 8. WALLET
    // ₹2,500 security deposit is NOT included
    // ==========================================

    walletBalance: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ==========================================
    // 9. ₹220 DAILY PAYMENT
    // Valid for 24 hours after confirmation
    // ==========================================

    dailyPayment: {
      amount: {
        type: Number,
        default: 220,
      },

      status: {
        type: String,
        enum: ["pending", "paid", "expired"],
        default: "pending",
      },

      transactionId: {
        type: String,
        default: "",
        trim: true,
      },

      paymentLinkId: {
        type: String,
        default: "",
        trim: true,
      },

      referenceId: {
        type: String,
        default: "",
        trim: true,
      },

      paymentMethod: {
        type: String,
        enum: ["upi", "qr", "other", ""],
        default: "",
      },

      paidAt: {
        type: Date,
        default: null,
      },

      expiresAt: {
        type: Date,
        default: null,
      },
    },

    // ==========================================
    // 10. DAILY PAYMENT HISTORY
    // Each successful ₹220 payment is recorded
    // ==========================================

    dailyPaymentHistory: [
      {
        amount: {
          type: Number,
          default: 220,
        },

        transactionId: {
          type: String,
          default: "",
          trim: true,
        },

        referenceId: {
          type: String,
          default: "",
          trim: true,
        },

        paymentMethod: {
          type: String,
          default: "",
        },

        paidAt: {
          type: Date,
          default: Date.now,
        },

        expiresAt: {
          type: Date,
          default: null,
        },
      },
    ],

    // ==========================================
    // 11. ACCOUNT STATUS
    // ==========================================

    accountStatus: {
      type: String,
      enum: ["active", "inactive", "blocked"],
      default: "active",
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    cancellationReason: {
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
// 12. PASSWORD HASHING
// ==========================================

riderSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);

  if (!this.passwordCreatedAt) {
    this.passwordCreatedAt = new Date();
  }
});

// ==========================================
// 13. PASSWORD COMPARISON
// ==========================================

riderSchema.methods.comparePassword = async function (
  enteredPassword
) {
  return bcrypt.compare(enteredPassword, this.password);
};

// ==========================================
// 14. MODEL EXPORT
// ==========================================

const Rider = mongoose.model("Rider", riderSchema);

module.exports = Rider;
