
const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGO_URI?.trim();

    if (!mongoURI) {
      throw new Error("MONGO_URI is missing in .env file");
    }

    if (
      !mongoURI.startsWith("mongodb://") &&
      !mongoURI.startsWith("mongodb+srv://")
    ) {
      throw new Error(
        "Invalid MONGO_URI. It must start with mongodb:// or mongodb+srv://"
      );
    }

    const connection = await mongoose.connect(mongoURI);

    console.log("MongoDB Connected Successfully");
    console.log("Database:", connection.connection.name);

  } catch (error) {
    console.error("MongoDB Connection Error:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
