
const Rider = require("../models/Rider");
const firebaseAuth = require("../config/firebaseAdmin");
const jwt = require("jsonwebtoken");

// ==========================================
// 1. NORMALIZE INDIAN MOBILE NUMBER
// ==========================================

const normalizeMobile = (mobile) => {
  let value = String(mobile || "").replace(/[\s()-]/g, "");

  if (/^[6-9]\d{9}$/.test(value)) {
    value = `+91${value}`;
  } else if (/^91[6-9]\d{9}$/.test(value)) {
    value = `+${value}`;
  }

  return value;
};

// ==========================================
// 2. GENERATE JWT TOKEN
// ==========================================

const generateToken = (rider) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    {
      riderId: rider._id,
      role: "rider",
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    }
  );
};

// ==========================================
// 3. SAFE RIDER DATA
// ==========================================

const getSafeRiderData = (rider) => ({
  id: rider._id,

  fullName: rider.fullName,
  mobile: rider.mobile,
  email: rider.email || "",

  mobileVerified: rider.mobileVerified,
  otpVerifiedAt: rider.otpVerifiedAt,
  passwordCreatedAt: rider.passwordCreatedAt,

  // Hub details
  hubId: rider.hubId || null,
  hubName: rider.hubName || "",

  // Onboarding
  onboardingStep: rider.onboardingStep,
  registrationStatus: rider.registrationStatus,

  // Security deposit
  registrationPayment: {
    amount: rider.registrationPayment?.amount || 2500,
    status: rider.registrationPayment?.status || "pending",
    paidAt: rider.registrationPayment?.paidAt || null,
  },

  registrationPaymentStatus:
    rider.registrationPayment?.status || "pending",

  // KYC
  kyc: {
    status: rider.kyc?.status || "not_submitted",
    remarks: rider.kyc?.remarks || "",
    submittedAt: rider.kyc?.submittedAt || null,
    reviewedAt: rider.kyc?.reviewedAt || null,
  },

  kycStatus: rider.kyc?.status || "not_submitted",
  kycRemarks: rider.kyc?.remarks || "",

  // Scooter images
  scooterImagesStatus:
    rider.scooterImagesStatus || "not_submitted",

  scooterImagesCount: rider.scooterImages?.length || 0,

  scooterImagesRemarks:
    rider.scooterImagesRemarks || "",

  // Wallet
  walletBalance: rider.walletBalance || 0,

  // Daily payment
  dailyPayment: {
    amount: rider.dailyPayment?.amount || 220,
    status: rider.dailyPayment?.status || "pending",
    paidAt: rider.dailyPayment?.paidAt || null,
    expiresAt: rider.dailyPayment?.expiresAt || null,
  },

  accountStatus: rider.accountStatus,
});

// ==========================================
// 4. REGISTER RIDER
// Firebase OTP must be verified first.
// Then rider creates password.
// ==========================================

exports.registerRider = async (req, res) => {
  try {
    const { fullName, mobile, email, password } = req.body;

    if (!fullName || !mobile || !password) {
      return res.status(400).json({
        success: false,
        message: "Full name, mobile number and password are required",
      });
    }

    const cleanedName = String(fullName).trim();
    const normalizedMobile = normalizeMobile(mobile);

    const cleanedEmail = email
      ? String(email).trim().toLowerCase()
      : "";

    // Validate name
    if (cleanedName.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid full name",
      });
    }

    // Validate mobile
    if (!/^\+91[6-9]\d{9}$/.test(normalizedMobile)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid Indian mobile number",
      });
    }

    // Validate password
    if (String(password).length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters",
      });
    }

    // Validate optional email
    if (
      cleanedEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    // Get Firebase ID token
    const authorization = req.headers.authorization || "";

    const firebaseToken = authorization.startsWith("Bearer ")
      ? authorization.split(" ")[1]
      : null;

    if (!firebaseToken) {
      return res.status(401).json({
        success: false,
        message: "Firebase authentication token is required",
      });
    }

    // Verify Firebase OTP session on backend
    const decodedFirebaseToken =
      await firebaseAuth.verifyIdToken(firebaseToken);

    const firebaseMobile = normalizeMobile(
      decodedFirebaseToken.phone_number
    );

    if (!firebaseMobile || firebaseMobile !== normalizedMobile) {
      return res.status(403).json({
        success: false,
        message: "Verified Firebase mobile number does not match",
      });
    }

    // Check existing rider
    const existingRider = await Rider.findOne({
      $or: [
        { mobile: normalizedMobile },
        { firebaseUid: decodedFirebaseToken.uid },
      ],
    });

    if (existingRider) {
      return res.status(409).json({
        success: false,
        message: "Rider account already exists. Please login.",
      });
    }

    // Create rider after successful OTP verification
    const rider = await Rider.create({
      fullName: cleanedName,
      mobile: normalizedMobile,
      email: cleanedEmail,

      firebaseUid: decodedFirebaseToken.uid,

      password: String(password),

      mobileVerified: true,
      otpVerifiedAt: new Date(),

      onboardingStep: "security_deposit",

      registrationStatus: "pending",

      registrationPayment: {
        amount: 2500,
        status: "pending",
      },

      kyc: {
        status: "not_submitted",
      },

      scooterImages: [],
      scooterImagesStatus: "not_submitted",

      walletBalance: 0,

      dailyPayment: {
        amount: 220,
        status: "pending",
      },

      accountStatus: "active",
    });

    const token = generateToken(rider);

    return res.status(201).json({
      success: true,
      message: "Rider account created successfully",

      token,

      rider: getSafeRiderData(rider),
    });
  } catch (error) {
    console.error("Rider Registration Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Rider account already exists. Please login.",
      });
    }

    if (
      error.code === "auth/id-token-expired" ||
      error.code === "auth/invalid-id-token"
    ) {
      return res.status(401).json({
        success: false,
        message: "Firebase session expired. Please verify your mobile again.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to register rider",
    });
  }
};

// ==========================================
// 5. RIDER LOGIN
// Mobile Number + Password
// Firebase OTP is not required for login.
// ==========================================

exports.loginRider = async (req, res) => {
  try {
    const { mobile, password } = req.body;

    if (!mobile || !password) {
      return res.status(400).json({
        success: false,
        message: "Mobile number and password are required",
      });
    }

    const normalizedMobile = normalizeMobile(mobile);

    if (!/^\+91[6-9]\d{9}$/.test(normalizedMobile)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid Indian mobile number",
      });
    }

    const rider = await Rider.findOne({
      mobile: normalizedMobile,
    }).select("+password");

    if (!rider) {
      return res.status(401).json({
        success: false,
        message: "Invalid mobile number or password",
      });
    }

    if (rider.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "Your account is not active. Please contact GIGSEV.",
      });
    }

    if (!rider.mobileVerified) {
      return res.status(403).json({
        success: false,
        message: "Please verify your mobile number first.",
      });
    }

    const isPasswordCorrect = await rider.comparePassword(
      String(password)
    );

    if (!isPasswordCorrect) {
      return res.status(401).json({
        success: false,
        message: "Invalid mobile number or password",
      });
    }

    const token = generateToken(rider);

    return res.status(200).json({
      success: true,
      message: "Login successful",

      token,

      rider: getSafeRiderData(rider),
    });
  } catch (error) {
    console.error("Rider Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to login",
    });
  }
};

// ==========================================
// 6. GET LOGGED-IN RIDER PROFILE
// ==========================================

exports.getMyProfile = async (req, res) => {
  try {
    const rider = await Rider.findById(req.user.riderId);

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: "Rider not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Rider profile fetched successfully",

      rider: getSafeRiderData(rider),
    });
  } catch (error) {
    console.error("Get Rider Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch rider profile",
    });
  }
};
