
const multer = require("multer");

const allowedMimeTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

const storage = multer.memoryStorage();

const fileFilter = (req, file, callback) => {
  if (!allowedMimeTypes.includes(file.mimetype)) {
    return callback(
      new Error("Only PDF, JPG and PNG files are allowed.")
    );
  }

  callback(null, true);
};

const uploadKycDocuments = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB per document
    files: 3,
  },
}).fields([
  { name: "aadhaar", maxCount: 1 },
  { name: "pan", maxCount: 1 },
  { name: "addressProof", maxCount: 1 },
]);

module.exports = uploadKycDocuments;
