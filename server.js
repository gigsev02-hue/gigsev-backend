
const dotenv = require("dotenv");
const path = require("path");

// Load local .env if available.
// On Render, environment variables come from the dashboard.
const envPath = path.join(__dirname, ".env");
const envResult = dotenv.config({ path: envPath });

if (envResult.error && envResult.error.code !== "ENOENT") {
  console.error("Environment configuration error:", envResult.error.message);
  process.exit(1);
}

if (envResult.error?.code === "ENOENT") {
  console.log(".env file not found. Using environment variables.");
}

const express = require("express");
const cors = require("cors");

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const driveRoutes = require("./routes/driveRoutes");
const kycRoutes = require("./routes/kycRoutes");

const {
  handleRazorpayWebhook,
} = require("./controllers/paymentController");

const app = express();

app.use(cors());

// Razorpay webhook must be before express.json()
app.post(
  "/api/payments/webhook",
  express.raw({
    type: "application/json",
    limit: "1mb",
  }),
  handleRazorpayWebhook
);

// Normal API JSON parser
app.use(express.json({ limit: "10mb" }));

// Health check
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "GIGSEV Backend API is running",
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "GIGSEV API is healthy",
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/drive", driveRoutes);
app.use("/api/kyc", kycRoutes);

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing");
    }

    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing");
    }

    await connectDB();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`GIGSEV Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server Startup Error:", error.message);
    process.exit(1);
  }
};

startServer();
