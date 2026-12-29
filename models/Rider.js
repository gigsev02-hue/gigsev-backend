
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const riderSchema = new mongoose.Schema(
  {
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

    password: {
      type: String,
      required: true,
      minlength: 8,
      select: false,
    },

    // Hub assigned by GIGSEV Fleet Team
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

    // Pending until the complete onboarding workflow is finished.
    registrationStatus: {
      type: String,
      enum: ["pending", "completed", "rejected"],
      default: "pending",
    },

    // ₹2,500 security deposit. Separate from wallet balance.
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

      paidAt: {
        type: Date,
        default: null,
      },
    },

    // KYC documents and Fleet Team review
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
          "verified",
          "rejected",
          "reupload_required",
        ],
        default: "not_submitted",
      },

      remarks: {
        type: String,
        default: "",
      },

      reviewedAt: {
        type: Date,
        default: null,
      },
    },

    // Exactly 5 scooter images will be required by the upload API.
    scooterImages: {
      type: [String],
      default: [],
    },

    scooterImagesStatus: {
      type: String,
      enum: [
        "not_submitted",
        "pending",
        "approved",
        "reupload_required",
      ],
      default: "not_submitted",
    },

    // Daily wallet. ₹2,500 security deposit is not added here.
    walletBalance: {
      type: Number,
      default: 0,
      min: 0,
    },

    accountStatus: {
      type: String,
      enum: ["active", "inactive", "blocked"],
      default: "active",
    },
  },
  {
    timestamps: true,
  }
);

// Hash password only when created or modified.
riderSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare login password with stored hash.
riderSchema.methods.comparePassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

const Rider = mongoose.model("Rider", riderSchema);

module.exports = Rider;
