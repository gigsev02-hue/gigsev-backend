
const Rider = require("../models/Rider");
const firebaseAuth = require("../config/firebaseAdmin");
const jwt = require("jsonwebtoken");

// Normalize Indian mobile number.
// Accepts: 9876543210, 919876543210, +919876543210
const normalizeMobile = (mobile) => {
  let value = String(mobile || "").replace(/[\s()-]/g, "");

  if (/^[6-9]\d{9}$/.test(value)) {
    value = `+91${value}`;
  } else if (/^91[6-9]\d{9}$/.test(value)) {
    value = `+${value}`;
  }

  return value;
};

// Generate application login token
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

// Safe rider data for API responses
const getSafeRiderData = (rider) => ({
  id: rider._id,
  fullName: rider.fullName,
  mobile: rider.mobile,
  email: rider.email || "",
  hubId: rider.hubId || null,
  hubName: rider.hubName || "",
  registrationStatus: rider.registrationStatus,
  registrationPaymentStatus: rider.registrationPayment?.status || "pending",
  kycStatus: rider.kyc?.status || "not_submitted",
  kycRemarks: rider.kyc?.remarks || "",
  scooterImagesStatus: rider.scooterImagesStatus || "not_submitted",
  walletBalance: rider.walletBalance || 0,
  accountStatus: rider.accountStatus,
});

// REGISTER RIDER
// This API must be called after successful Firebase OTP verification.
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
    const cleanedEmail = email ? String(email).trim().toLowerCase() : "";

    if (cleanedName.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid full name",
      });
    }

    if (!/^\+91[6-9]\d{9}$/.test(normalizedMobile)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid Indian mobile number",
      });
    }

    if (String(password).length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters",
      });
    }

    if (
      cleanedEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    // Firebase ID token from the successfully verified OTP session.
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

    // Verify Firebase token on backend.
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

    // Check existing account.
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

    // Create rider account.
    // Registration remains pending until the onboarding workflow is completed.
    const rider = await Rider.create({
      fullName: cleanedName,
      mobile: normalizedMobile,
      email: cleanedEmail,
      firebaseUid: decodedFirebaseToken.uid,
      password: String(password),
      registrationStatus: "pending",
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

// RIDER LOGIN
// Login uses mobile number + password. Firebase OTP is not required here.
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

// GET LOGGED-IN RIDER PROFILE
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
