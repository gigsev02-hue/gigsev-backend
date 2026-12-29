
const express = require("express");
const router = express.Router();

const protect = require("../middleware/authMiddleware");
const uploadKycDocuments = require("../middleware/kycUpload");

const {
  uploadKycDocuments: uploadKycController,
} = require("../controllers/kycController");

router.post(
  "/upload",
  protect,
  (req, res, next) => {
    uploadKycDocuments(req, res, (error) => {
      if (error) {
        console.error("MULTER KYC ERROR:", error);

        return res.status(400).json({
          success: false,
          message:
            error.code === "LIMIT_FILE_SIZE"
              ? "Each document must be smaller than 5 MB."
              : error.code === "LIMIT_FILE_COUNT"
              ? "Maximum 3 documents are allowed."
              : error.code === "LIMIT_UNEXPECTED_FILE"
              ? "Unexpected document field. Please check the upload form."
              : error.message || "Document upload validation failed.",
        });
      }

      next();
    });
  },
  uploadKycController
);

module.exports = router;
