const dotenv = require("dotenv");
const path = require("path");
const driveRoutes = require("./routes/driveRoutes");
const kycRoutes = require("./routes/kycRoutes");

const envResult = dotenv.config({
  path: path.join(__dirname, ".env"),
});

if (envResult.error) {
  console.error("ENV FILE ERROR:", envResult.error.message);
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const paymentRoutes = require("./routes/paymentRoutes");

const {
  handleRazorpayWebhook,
} = require("./controllers/paymentController");

const app = express();

app.use(cors());

// IMPORTANT: Webhook route must be before express.json().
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

// Authentication routes
app.use("/api/auth", authRoutes);

// Payment routes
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